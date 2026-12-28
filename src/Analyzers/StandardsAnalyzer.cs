using System.Collections.Immutable;
using System.Xml.Linq;

using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Diagnostics;

namespace MetricHarbor.Analyzers;

/// <summary>
/// Verifies the source conventions and application boundaries in each handwritten file.
/// </summary>
[DiagnosticAnalyzer(LanguageNames.CSharp)]
public sealed class StandardsAnalyzer : DiagnosticAnalyzer
{
    /// <inheritdoc/>
    public override ImmutableArray<DiagnosticDescriptor> SupportedDiagnostics => [_rule];

    /// <inheritdoc/>
    public override void Initialize(AnalysisContext context)
    {
        context.ConfigureGeneratedCodeAnalysis(GeneratedCodeAnalysisFlags.None);
        context.EnableConcurrentExecution();
        context.RegisterSemanticModelAction(Inspect);
    }

    private static void Inspect(SemanticModelAnalysisContext context)
    {
        var model = context.SemanticModel;
        var tree = model.SyntaxTree;
        var root = tree.GetRoot(context.CancellationToken);
        var config = context.Options.AnalyzerConfigOptionsProvider;
        config.GlobalOptions.TryGetValue("build_property.IsTestProject", out var flag);
        var test = bool.TryParse(flag, out var enabled) && enabled;
        config.GetOptions(tree).TryGetValue("max_line_length", out var length);
        var limit = int.TryParse(length, out var width) ? width : 110;
        void Fail(SyntaxNode node, string message)
        {
            context.ReportDiagnostic(Diagnostic.Create(_rule, node.GetLocation(), message));
        }
        if (!test)
        {
            foreach (var line in tree.GetText(context.CancellationToken).Lines)
            {
                if (line.Span.Length > limit)
                    context.ReportDiagnostic(Diagnostic.Create(_rule, Location.Create(tree, line.Span),
                        "Keep production source within max_line_length"));
            }
        }

        var types = root.DescendantNodes().Where(n => n is BaseTypeDeclarationSyntax or
            DelegateDeclarationSyntax).ToArray();
        foreach (var type in types.Skip(1))
            Fail(type, "Move each type to its own file");
        var host = model.Compilation.AssemblyName == "MetricHarbor";
        var composition = host && types.FirstOrDefault() is ClassDeclarationSyntax declared &&
            model.GetDeclaredSymbol(declared)?.ToDisplayString() == "MetricHarbor.Composition";
        foreach (var type in types.OfType<TypeDeclarationSyntax>())
        {
            var fields = false;
            foreach (var member in type.Members)
            {
                if (member is BaseFieldDeclarationSyntax)
                    fields = true;
                else if (fields)
                    Fail(member, "Keep fields and constants last");
            }
        }
        foreach (var node in root.DescendantNodes())
        {
            if (!test && node is MemberDeclarationSyntax member && node is not BaseNamespaceDeclarationSyntax)
            {
                var symbol = member is BaseFieldDeclarationSyntax field ?
                    model.GetDeclaredSymbol(field.Declaration.Variables.First()) :
                        model.GetDeclaredSymbol(member);
                if (symbol is INamedTypeSymbol || symbol?.DeclaredAccessibility is Accessibility.Public or
                    Accessibility.Internal or Accessibility.ProtectedOrInternal ||
                    member.GetLeadingTrivia().Any(t => t.HasStructure &&
                        t.GetStructure() is DocumentationCommentTriviaSyntax))
                    CheckDocs(member, symbol, limit, Fail);
            }
            if (node is ParameterSyntax parameter &&
                model.GetDeclaredSymbol(parameter) is IParameterSymbol arg)
            {
                if (arg.Type.Name == "ILogger" &&
                    arg.Type.ContainingNamespace.ToString() == "Microsoft.Extensions.Logging")
                    CheckLogger(parameter, arg, model, Fail);
                if (!test && !composition &&
                    parameter.Parent?.Parent is ConstructorDeclarationSyntax or ClassDeclarationSyntax &&
                    arg.Type.TypeKind == TypeKind.Class && IsService(arg.Type))
                    Fail(node, "Inject an interface for each service");
                if (!test && host && !composition && Forbidden(arg.Type))
                    Fail(node, "Host handlers may depend only on application ports");
            }
            if (node is SimpleNameSyntax name)
            {
                var symbol = model.GetSymbolInfo(name).Symbol;
                if (symbol is IAliasSymbol alias)
                    symbol = alias.Target;
                if ((model.Compilation.AssemblyName == "MetricHarbor.Abstractions" ||
                    model.Compilation.AssemblyName is "MetricHarbor.Logic" or "MetricHarbor.Persistence" &&
                    name.Ancestors().Any(n => n is ParameterSyntax or PropertyDeclarationSyntax or
                        FieldDeclarationSyntax || n is MethodDeclarationSyntax m &&
                        m.ReturnType.Span.Contains(name.Span)))
                    &&
                    symbol is INamedTypeSymbol { Name: "Guid" } uuid &&
                    uuid.ContainingNamespace.ToDisplayString() == "System")
                    Fail(node, "Use a typed identifier in application ports");
                if (model.Compilation.AssemblyName == "MetricHarbor.Logic" &&
                    symbol?.ContainingNamespace?.ToDisplayString().StartsWith("System.Text.Json",
                        StringComparison.Ordinal) == true)
                    Fail(node, "Parse transport formats outside Logic");
                if (symbol is INamedTypeSymbol t && t.Name is "NullLogger" or "NullLoggerFactory" &&
                    t.ContainingNamespace.ToString().StartsWith("Microsoft.Extensions.Logging",
                        StringComparison.Ordinal))
                    Fail(node, "Use a configured logger");
                if (!test && !composition && (symbol is INamedTypeSymbol
                    {
                        Name: "IConfiguration" or
                    "IConfigurationSection" or "IServiceProvider" or "ConfigurationManager"
                    }
                    || symbol is IMethodSymbol
                    {
                        Name: "GetService" or "GetRequiredService" or
                        "GetEnvironmentVariable" or "GetEnvironmentVariables" or "GetSection"
                    }
                    || symbol is IPropertySymbol { Name: "RequestServices" or "Configuration" } &&
                       symbol.ContainingNamespace.ToString().StartsWith("Microsoft.",
                           StringComparison.Ordinal)))
                    Fail(node, "Resolve configuration and services in Composition");
                if (!test && symbol is IMethodSymbol { Name: "BuildServiceProvider" })
                    Fail(node, "Use one service provider");
            }
            if (node is InvocationExpressionSyntax call &&
                model.GetSymbolInfo(call).Symbol is IMethodSymbol method &&
                method.Name.StartsWith("Map", StringComparison.Ordinal) &&
                    method.ContainingNamespace.ToString().StartsWith("Microsoft.AspNetCore",
                    StringComparison.Ordinal))
            {
                foreach (var argument in call.ArgumentList.Arguments)
                {
                    var expression = argument.Expression;
                    var signature = model.GetSymbolInfo(expression).Symbol as IMethodSymbol ??
                        (model.GetTypeInfo(expression).Type as INamedTypeSymbol)?.DelegateInvokeMethod;
                    if (signature?.Parameters.Any(p => Forbidden(p.Type)) == true)
                        Fail(argument, "Route delegates cannot use storage services");
                }
            }
            if (!test && node is VariableDeclaratorSyntax variable &&
                model.GetDeclaredSymbol(variable) is ILocalSymbol { IsConst: true } or
                    IFieldSymbol { IsConst: true } &&
                variable.Identifier.ValueText.Any(char.IsLower))
                Fail(node, "Use upper snake case for constants");
            if (!test && model.Compilation.AssemblyName == "MetricHarbor.Models" &&
                node is LiteralExpressionSyntax { Token.Value: int value } threshold && value > 1 &&
                threshold.Parent is BinaryExpressionSyntax comparison &&
                comparison.Kind() is SyntaxKind.GreaterThanExpression or
                    SyntaxKind.GreaterThanOrEqualExpression
                    or SyntaxKind.LessThanExpression or SyntaxKind.LessThanOrEqualExpression &&
                comparison.ChildNodes().OfType<MemberAccessExpressionSyntax>().Any(access =>
                    access.Name.Identifier.ValueText is "Count" or "Length"))
                Fail(node, "Name collection size limits in the owning model");
            if (!test && node is LiteralExpressionSyntax literal &&
                literal.Parent is BinaryExpressionSyntax binary &&
                (binary.IsKind(SyntaxKind.MultiplyExpression) || binary.IsKind(SyntaxKind.DivideExpression) ||
                    binary.IsKind(SyntaxKind.ModuloExpression)) &&
                literal.Token.Value is int number && number > 1 &&
                    !literal.Ancestors().OfType<VariableDeclaratorSyntax>().Any())
                Fail(node, "Name numeric conversion factors");
        }
    }

    private static bool IsService(ITypeSymbol type) =>
        type.ContainingAssembly?.Name is "MetricHarbor.Persistence" or "MetricHarbor.Logic" or
            "MetricHarbor.Abstractions";

    private static bool Forbidden(ITypeSymbol type) => type switch
    {
        IArrayTypeSymbol array => Forbidden(array.ElementType),
        INamedTypeSymbol named => named.TypeArguments.Any(Forbidden) ||
            IsService(named) && named.ContainingNamespace.ToString() != "MetricHarbor.Abstractions.Ports",
        _ => false
    };

    private static void CheckLogger(ParameterSyntax node, IParameterSymbol arg, SemanticModel model,
        Action<SyntaxNode, string> fail)
    {
        const string REQUIRED_LOGGER =
            "Require a logger and call ArgumentNullException.ThrowIfNull before use";
        if (arg.IsOptional || arg.NullableAnnotation == NullableAnnotation.Annotated)
            fail(node, REQUIRED_LOGGER);
        if (node.Parent?.Parent is ConstructorDeclarationSyntax { Initializer: { } initializer } &&
            initializer.IsKind(SyntaxKind.ThisConstructorInitializer) &&
            initializer.ArgumentList.Arguments.Any(a => a.Expression.ToString() == arg.Name))
            return;
        var callable = node.Parent is ParameterListSyntax ? node.Parent.Parent : node.Parent;
        var body = callable switch
        {
            BaseMethodDeclarationSyntax method => method.Body,
            LocalFunctionStatementSyntax local => local.Body,
            AnonymousFunctionExpressionSyntax anonymous => anonymous.Block,
            _ => null
        };
        if (body == null)
        {
            if (callable is TypeDeclarationSyntax or BaseMethodDeclarationSyntax { ExpressionBody: not null }
                or LocalFunctionStatementSyntax or AnonymousFunctionExpressionSyntax)
                fail(node, REQUIRED_LOGGER);
            return;
        }
        foreach (var statement in body.Statements)
        {
            if (statement is not ExpressionStatementSyntax { Expression: InvocationExpressionSyntax call } ||
                model.GetSymbolInfo(call).Symbol is not IMethodSymbol
                {
                    Name: "ThrowIfNull",
                    ContainingType.Name: "ArgumentNullException"
                } guard ||
                guard.ContainingNamespace.ToString() != "System")
                break;
            if (call.ArgumentList.Arguments.FirstOrDefault()?.Expression.ToString() == arg.Name)
                return;
        }
        fail(node, REQUIRED_LOGGER);
    }

    private static void CheckDocs(MemberDeclarationSyntax member, ISymbol? symbol, int limit,
        Action<SyntaxNode, string> fail)
    {
        var trivia = member.GetLeadingTrivia().LastOrDefault(t =>
            t.IsKind(SyntaxKind.SingleLineDocumentationCommentTrivia));
        var indent = member.GetLocation().GetLineSpan().StartLinePosition.Character;
        var lines = trivia.ToFullString().TrimEnd().Split('\n');
        if (lines[0].Length == 0)
        {
            fail(member, "Document the declaration");
            return;
        }
        var content = lines.Select(l => l.Trim().TrimStart('/').Trim()).ToArray();
        if (member.SyntaxTree.GetLineSpan(trivia.FullSpan).StartLinePosition.Character != indent ||
            lines.Skip(1).Any(l => l.IndexOf("///", StringComparison.Ordinal) != indent) ||
            lines.Any(l => l.TrimEnd().TrimStart().Length + indent > limit) ||
            content.Any(l => l.Contains("<") && !l.EndsWith("/>", StringComparison.Ordinal) &&
                (!l.StartsWith("<", StringComparison.Ordinal) || l.IndexOf('>') != l.Length - 1)))
            fail(member, "Align XML comments, respect the line limit and separate paired tags");
        XElement doc;
        try
        {
            doc = XElement.Parse("<doc>" + string.Join("\n", content) + "</doc>");
        }
        catch (System.Xml.XmlException) { fail(member, "Malformed XML"); return; }
        if (doc.Element("inheritdoc") != null)
        {
            if (symbol == null || !(symbol.IsOverride ||
                symbol.ContainingType is { } owner && owner.AllInterfaces.SelectMany(i => i.GetMembers())
                    .Any(m => SymbolEqualityComparer.Default.Equals(
                        owner.FindImplementationForInterfaceMember(
                        m), symbol))))
                fail(member, "Use inheritdoc only for an inherited contract");
            return;
        }
        if (string.IsNullOrWhiteSpace(doc.Element("summary")?.Value))
            fail(member, "Provide a nonempty summary");
        var parameters = member.ChildNodes().OfType<BaseParameterListSyntax>().SelectMany(list =>
            list.Parameters);
        foreach (var group in doc.Elements("param").GroupBy(p => p.Attribute("name")?.Value))
            if (group.Count() != 1 || !parameters.Any(p => p.Identifier.ValueText == group.Key))
                fail(member, "Document each actual parameter exactly once");
        foreach (var p in parameters)
            if (!doc.Elements("param").Any(x => x.Attribute("name")?.Value == p.Identifier.ValueText &&
                !string.IsNullOrWhiteSpace(x.Value)))
                fail(member, "Document parameter " + p.Identifier.ValueText);
        if (member is MethodDeclarationSyntax m && m.ReturnType.ToString() != "void" &&
            string.IsNullOrWhiteSpace(doc.Element("returns")?.Value))
            fail(member, "Describe the return value");
    }

    private static readonly DiagnosticDescriptor _rule = new("MH0001", "Source contract", "{0}",
        "Architecture", DiagnosticSeverity.Error, true);
}
