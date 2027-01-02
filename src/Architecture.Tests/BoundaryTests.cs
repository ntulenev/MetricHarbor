using System.Xml.Linq;

using MetricHarbor.Models;

using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace MetricHarbor.Architecture.Tests;

public sealed class BoundaryTests
{
    [Theory]
    [InlineData("Models", "")]
    [InlineData("Abstractions", "Models")]
    [InlineData("Persistence", "Abstractions,Models")]
    [InlineData("Logic", "Abstractions,Models")]
    [InlineData("Transport", "Models")]
    [InlineData("MetricHarbor", "Abstractions,Logic,Models,Persistence,Transport")]
    public void ReferencesAreExplicit(string name, string expected)
    {
        var file = Path.Combine(AppContext.BaseDirectory, "../../../../", name, name + ".csproj");
        var refs = XDocument.Load(file).Descendants("ProjectReference")
            .Select(x => Path.GetFileNameWithoutExtension(x.Attribute("Include")!.Value)).Order(StringComparer.Ordinal);
        Assert.Equal(expected, string.Join(",", refs));
    }

    [Fact]
    public void DomainUsesNeitherJsonAttributesNorSerialization()
    {
        Assert.DoesNotContain(typeof(ProjectId).Assembly.GetReferencedAssemblies(),
            reference => reference.Name is "System.Text.Json" or "Newtonsoft.Json");
    }

    [Fact]
    public void DatasetCannotStandInForProject()
    {
        var code = """
            using MetricHarbor.Models;
            public class Sample
            {
                public void Check(ProjectId p,DatasetId d)
                {
                    Accept(d);
                    _ = p == d;
                }
                private void Accept(ProjectId id){}
            }
            """;
        var refs = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!).Split(Path.PathSeparator)
            .Append(typeof(ProjectId).Assembly.Location).Distinct().Select(path => MetadataReference.CreateFromFile(path));
        var compile = CSharpCompilation.Create("Boundary", [CSharpSyntaxTree.ParseText(code)], refs,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        var errors = compile.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).Select(d => d.Id).Order().ToArray();
        Assert.Equal(["CS0019", "CS1503"], errors);
    }
}
