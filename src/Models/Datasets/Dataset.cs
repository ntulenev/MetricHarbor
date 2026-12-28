using System.Collections.Immutable;

namespace MetricHarbor.Models;

/// <summary>
/// Versioned contract for a series of time-stamped observations.
/// </summary>
public sealed class Dataset
{
    /// <summary>
    /// Restores a validated dataset.
    /// </summary>
    /// <param name="projectId">
    /// Parent project.
    /// </param>
    /// <param name="id">
    /// Stable identifier.
    /// </param>
    /// <param name="key">
    /// Stable code.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="timeZone">
    /// IANA time zone.
    /// </param>
    /// <param name="grain">
    /// Temporal grain.
    /// </param>
    /// <param name="fields">
    /// Columns beyond observation time.
    /// </param>
    /// <param name="version">
    /// Schema version.
    /// </param>
    /// <param name="revision">
    /// Optimistic revision.
    /// </param>
    /// <param name="archived">
    /// Archive flag.
    /// </param>
    public Dataset(ProjectId projectId, DatasetId id, DatasetKey key, string name, string timeZone,
        string grain, ImmutableArray<Field> fields, int version, long revision, bool archived)
    {
        if (projectId == null || id == null || key == null || version < 1 || revision < version ||
            grain is not ("day" or "instant") ||
           !TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out _) || timeZone != "UTC" &&
               !timeZone.Contains('/'))
            throw new Rejection("invalid_schema");
        if (fields.IsDefaultOrEmpty || fields.Length > MAX_FIELDS || fields.Select(f =>
            f.Key).Distinct().Count() != fields.Length ||
            fields.Select(f => f.Id).Distinct().Count() != fields.Length)
            throw new Rejection("invalid_fields");
        foreach (var f in fields)
        {
            Label.Require(f.Name);
            if (f.Id == null || f.Key == null || f.KeyPart && !f.Required || f.Type is not ("text" or
                "number" or "boolean" or "date") ||
               f.Prepared && f.Type != "number" || f.Allowed.IsDefault ||
                   f.Allowed.Any(string.IsNullOrWhiteSpace))
                throw new Rejection("invalid_field");
        }
        ProjectId = projectId;
        Id = id;
        Key = key;
        Name = Label.Require(name);
        TimeZone = timeZone;
        Grain = grain;
        Fields = fields;
        Version = version;
        Revision = revision;
        Archived = archived;
    }
    /// <summary>
    /// Project Id of this dataset.
    /// </summary>
    public ProjectId ProjectId
    {
        get;
    }
    /// <summary>
    /// Id of this dataset.
    /// </summary>
    public DatasetId Id
    {
        get;
    }
    /// <summary>
    /// Key of this dataset.
    /// </summary>
    public DatasetKey Key
    {
        get;
    }
    /// <summary>
    /// Name of this dataset.
    /// </summary>
    public string Name
    {
        get;
    }
    /// <summary>
    /// Time Zone of this dataset.
    /// </summary>
    public string TimeZone
    {
        get;
    }
    /// <summary>
    /// Grain of this dataset.
    /// </summary>
    public string Grain
    {
        get;
    }
    /// <summary>
    /// Fields of this dataset.
    /// </summary>
    public ImmutableArray<Field> Fields
    {
        get;
    }
    /// <summary>
    /// Version of this dataset.
    /// </summary>
    public int Version
    {
        get;
    }
    /// <summary>
    /// Revision of this dataset.
    /// </summary>
    public long Revision
    {
        get;
    }
    /// <summary>
    /// Archived of this dataset.
    /// </summary>
    public bool Archived
    {
        get;
    }
    /// <summary>
    /// Creates the initial schema with observation time as the mandatory key component.
    /// </summary>
    /// <param name="project">
    /// Project.
    /// </param>
    /// <param name="key">
    /// Dataset code.
    /// </param>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="zone">
    /// Calendar zone.
    /// </param>
    /// <param name="grain">
    /// Temporal resolution.
    /// </param>
    /// <param name="fields">
    /// Typed fields.
    /// </param>
    /// <returns>
    /// New dataset.
    /// </returns>
    public static Dataset Define(ProjectId project, DatasetKey key, string name, string zone, string grain,
        ImmutableArray<Field> fields) =>
        new(project, new(Guid.NewGuid()), key, name, zone, grain, [.. fields.Select(f => f.Normalize())], 1,
            1, false);
    /// <summary>
    /// Extends an existing schema with one optional field.
    /// </summary>
    /// <param name="field">
    /// New column.
    /// </param>
    /// <param name="expected">
    /// Original revision.
    /// </param>
    /// <returns>
    /// Next schema.
    /// </returns>
    public Dataset Extend(Field field, long expected)
    {
        Models.Revision.Check(expected, Revision);
        if (Archived || field.Required || field.KeyPart)
            throw new Rejection("schema_conflict");
        return new(ProjectId, Id, Key, Name, TimeZone, Grain, Fields.Add(field.Normalize()), Version + 1,
            Revision + 1, false);
    }
    /// <summary>
    /// Changes the label or retires this dataset.
    /// </summary>
    /// <param name="name">
    /// Display name.
    /// </param>
    /// <param name="archived">
    /// Archive flag.
    /// </param>
    /// <param name="expected">
    /// Expected revision.
    /// </param>
    /// <returns>
    /// New metadata.
    /// </returns>
    public Dataset Configure(string name, bool archived, long expected)
    {
        Models.Revision.Check(expected, Revision);
        return new(ProjectId, Id, Key, name, TimeZone, Grain, Fields, Version, Revision + 1, archived);
    }

    /// <summary>
    /// Protects the source of every retained metric version, including publication history.
    /// </summary>
    /// <param name="hasVersions">
    /// Whether any historical or current definition uses this dataset.
    /// </param>
    public void CheckRetirement(bool hasVersions)
    {
        if (Archived && hasVersions)
            throw new Rejection("dependency");
    }

    private const int MAX_FIELDS = 64;
}
