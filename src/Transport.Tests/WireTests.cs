using System.Text.Json;

using MetricHarbor.Models;
using MetricHarbor.Transport;

namespace MetricHarbor.Transport.Tests;

public sealed class WireTests
{
    [Theory]
    [InlineData("0.000000000001", true)]
    [InlineData("1e-13", false)]
    [InlineData("999999999999999", true)]
    [InlineData("1000000000000000", false)]
    [InlineData("1.234567890123456789012345678901", false)]
    [InlineData("1.2000000000000000000000e-5", true)]
    [InlineData("1e-888", false)]
    public void DecimalBoundariesAreCheckedBeforeRounding(string token, bool allowed)
        => Assert.Equal(allowed, FieldValue.TryNumber(token, out _));

    [Fact]
    public void OrdinaryPointsKeepTheirWireSizeAndRatesHaveExactInputs()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Wire.Configure(options);
        var point = JsonSerializer.SerializeToElement(new Point(null, null, 2), options);
        Assert.False(point.TryGetProperty("rate", out _));
        Assert.False(point.TryGetProperty("gap", out _));
        var gap = JsonSerializer.SerializeToElement(new Point("2028-02-29", null, null, Gap: true), options);
        Assert.True(gap.GetProperty("gap").GetBoolean());
        var rate = JsonSerializer.SerializeToElement(RateInputs.Percentage(null, null, 9, 10, 2), options);
        Assert.Equal("9", rate.GetProperty("rate").GetProperty("numerator").GetString());
    }

    [Fact]
    public void BatchOptionsAreClosedAndRequirePositiveSchemaVersions()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Wire.Configure(options);
        var body = """
            {"batchId":"c637b416-f5ad-40d0-b721-a17ca144ca21","schemaVersion":1,"rows":[{}]}
            """;
        var batch = JsonSerializer.Deserialize<BatchInput>(body, options)!;
        Assert.Equal("upsert", batch.Parse().Mode);
        Assert.Equal("append", (batch with
        {
            Mode = "append"
        }).Parse().Mode);
        var typo = body.Replace("\"rows\"", "\"writeMode\":\"append\",\"rows\"");
        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<BatchInput>(typo, options));
        foreach (var version in new[] { -1, 0 })
            Assert.Equal("invalid_request",
                Assert.Throws<Rejection>(() => (batch with { SchemaVersion = version }).Parse()).Code);
    }

    [Fact]
    public void IdentifiersStayScalarAndNumbersAreCanonical()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Wire.Configure(options);
        var project = new ProjectId(Guid.NewGuid());
        var json = JsonSerializer.Serialize(new[] { project }, options);
        Assert.Equal("[\"" + project + "\"]", json);
        Assert.Equal(project, JsonSerializer.Deserialize<ProjectId[]>(json, options)!.Single());
        var payload = """
         {"batchId":"c637b416-f5ad-40d0-b721-a17ca144ca21","schemaVersion":1,"rows":[{"count":12.00}]}
         """;
        var batch = JsonSerializer.Deserialize<BatchInput>(payload, options)!.Parse();
        Assert.Equal("12", batch.Rows.Single()["count"].Text);
        var again = JsonSerializer.Deserialize<BatchInput>(payload.Replace("12.00", "12"), options)!.Parse();
        Assert.Equal(batch.Fingerprint(), again.Fingerprint());
    }
}
