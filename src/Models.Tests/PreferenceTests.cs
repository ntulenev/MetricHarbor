using MetricHarbor.Models;

namespace MetricHarbor.Models.Tests;

public sealed class PreferenceTests
{
    [Fact]
    public void OnlyPublishedTargetsAndKnownZonesAreSelectable()
    {
        var settings = new ProjectPreferences("Sample", "", "primary", "UTC");
        settings.Validate(["primary"]);
        Assert.Throws<Rejection>(() => settings.Validate(["different"]));
        Assert.Throws<Rejection>(() => (settings with { Zone = "no/such-zone" }).Validate(["primary"]));
    }
}
