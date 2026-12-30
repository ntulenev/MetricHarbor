using System.Text.Json;

using MetricHarbor.Models;

namespace MetricHarbor.Transport.Tests;

public sealed class ProposalReaderTests
{
    [Fact]
    public void ParsesAnExplicitPublishedPin()
    {
        var result = ProposalReader.Read(Input(""));
        Assert.Equal("volume", result.Requirements().Single().Key.Value);
    }

    [Theory]
    [InlineData(",\"localValue\":\"private\"")]
    [InlineData(",\"filters\":{\"team\":\"private\"}")]
    [InlineData(",\"detail\":{\"dashboard\":\"foreign\"}")]
    [InlineData(",\"sql\":\"unsupported\"")]
    [InlineData(",\"version\":2")]
    public void RefusesExtraOrRepeatedProperties(string extra)
    {
        Assert.Throws<Rejection>(() => ProposalReader.Read(Input(extra)));
    }

    private static JsonElement Input(string extra) => JsonSerializer.Deserialize<JsonElement>(
        """
        {"format":1,"name":"Stability","pages":[{"name":"Summary","section":"Core","widgets":[
        {"key":"volume","version":1,"title":"Releases","type":"auto","interval":"total"
        """ + extra + "}]}]}");
}
