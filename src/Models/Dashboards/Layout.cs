namespace MetricHarbor.Models;

/// <summary>
/// Rectangle in a twelve-column section.
/// </summary>
/// <param name="X">
/// Horizontal offset.
/// </param>
/// <param name="Y">
/// Vertical offset.
/// </param>
/// <param name="Width">
/// Column span.
/// </param>
/// <param name="Height">
/// Row span.
/// </param>
public sealed record Layout(int X, int Y, int Width, int Height)
{
    /// <summary>
    /// Checks section boundaries.
    /// </summary>
    public void Validate()
    {
        if (X < 0 || Y is < 0 or > 1000 || Width is < 1 or > 12 || Height is < 1 or > 40 || X > 12 - Width)
            throw new Rejection("outside_grid");
    }
    /// <summary>
    /// Tests rectangle intersection, allowing shared edges.
    /// </summary>
    /// <param name="other">
    /// Neighbor.
    /// </param>
    /// <returns>
    /// Whether the cells intersect.
    /// </returns>
    public bool Overlaps(Layout other) => X < other.X + other.Width && other.X < X + Width && Y < other.Y + other.Height && other.Y < Y + Height;
}
