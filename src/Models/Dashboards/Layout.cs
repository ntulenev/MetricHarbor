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
        const int GRID_COLUMNS = 12;
        const int MAX_ROW = 1000;
        const int MAX_HEIGHT = 40;
        if (X < 0 || Y is < 0 or > MAX_ROW || Width is < 1 or > GRID_COLUMNS ||
            Height is < 1 or > MAX_HEIGHT || X > GRID_COLUMNS - Width)
            throw new Rejection("outside_grid");
    }
    /// <summary>
    /// Reserves space for the title, plot and reading controls when editing a layout.
    /// </summary>
    /// <param name="type">
    /// Presentation selected for this widget.
    /// </param>
    public void RequireReadable(string type)
    {
        const int TILE_SIZE = 3;
        const int MIN_WIDTH = 4;
        const int MIN_HEIGHT = 5;
        if (type == "kpi" ? Width < TILE_SIZE || Height < TILE_SIZE :
            Width < MIN_WIDTH || Height < MIN_HEIGHT)
            throw new Rejection("invalid_widget");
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
    public bool Overlaps(Layout other) => X < other.X + other.Width && other.X < X + Width && Y < other.Y +
        other.Height && other.Y < Y + Height;
}
