using System.Text.Json;

using MetricHarbor.Models;
using MetricHarbor.Transport;

namespace MetricHarbor.Transport.Tests;

public sealed class WireTests
{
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
