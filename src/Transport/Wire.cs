using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;

using MetricHarbor.Models;

namespace MetricHarbor.Transport;

/// <summary>
/// Keeps identifiers scalar in REST and tool responses.
/// </summary>
public static class Wire
{
    /// <summary>
    /// Registers the shared public value formats.
    /// </summary>
    /// <param name="options">
    /// Serializer to configure.
    /// </param>
    public static void Configure(JsonSerializerOptions options)
    {
        // Ordinary series can contain thousands of points. Keep their existing payload unchanged.
        var resolver = options.TypeInfoResolver ?? new DefaultJsonTypeInfoResolver();
        options.TypeInfoResolver = resolver.WithAddedModifier(type =>
        {
            if (type.Type == typeof(PortfolioRequest) || type.Type == typeof(PortfolioSelection) ||
                type.Type == typeof(BatchInput))
                type.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow;
            if (type.Type == typeof(ReviewSchedule))
            {
                var dispatch = type.Properties.FirstOrDefault(p =>
                    p.AttributeProvider is System.Reflection.PropertyInfo property &&
                    property.Name == nameof(ReviewSchedule.DispatchAt));
                if (dispatch != null)
                    type.Properties.Remove(dispatch);
            }
            if (type.Type == typeof(Dashboard))
            {
                foreach (var property in type.Properties.Where(p => p.PropertyType == typeof(TemplateId)))
                    property.ShouldSerialize = (_, _) => false;
            }
            if (type.Type == typeof(Point))
            {
                foreach (var property in type.Properties.Where(p =>
                    p.Name.Equals(nameof(Point.Gap), StringComparison.OrdinalIgnoreCase) ||
                    p.Name.Equals(nameof(Point.MissingSummand), StringComparison.OrdinalIgnoreCase)))
                    property.ShouldSerialize = (_, value) => value is true;
                foreach (var property in type.Properties.Where(p => p.PropertyType == typeof(RateInputs) ||
                    p.PropertyType == typeof(PeriodComparison)))
                    property.ShouldSerialize = (_, value) => value != null;
            }
        });
        options.RespectNullableAnnotations = true;
        options.AllowDuplicateProperties = false;
        options.Converters.Add(new ScalarConverter<ProjectId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<QualityIssueId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<UserId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<DatasetId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<FieldId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<MetricId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<TemplateId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<DashboardId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<ViewId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<PageId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<EditionId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<DecisionId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<WidgetId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<SectionId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<ProposalId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<IntegrationId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<BatchId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<RowId>(s => new(Guid.Parse(s))));
        options.Converters.Add(new ScalarConverter<ProjectSlug>(s => new(s)));
        options.Converters.Add(new ScalarConverter<MetricKey>(s => new(s)));
        options.Converters.Add(new ScalarConverter<DatasetKey>(s => new(s)));
        options.Converters.Add(new ScalarConverter<FieldKey>(s => new(s)));
    }
}
