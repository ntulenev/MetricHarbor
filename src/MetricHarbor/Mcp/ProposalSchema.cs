using System.Text.Json;

namespace MetricHarbor;

/// <summary>
/// Describes the closed proposal input accepted by the authoring endpoint.
/// </summary>
internal static class ProposalSchema
{
    /// <summary>
    /// Returns the versioned schema shared by validation and submission.
    /// </summary>
    /// <returns>
    /// The proposal argument schema.
    /// </returns>
    internal static JsonElement Definition() => Schema;

    private static readonly JsonElement Schema = JsonSerializer.Deserialize<JsonElement>("""
        {
          "type":"object","additionalProperties":false,"required":["format","name","pages"],
          "properties":{
            "format":{"type":"integer","const":1},
            "name":{"type":"string"},
            "from":{"type":"string","format":"date"},
            "to":{"type":"string","format":"date"},
            "pages":{"type":"array","minItems":1,"maxItems":5,"items":{
              "type":"object","additionalProperties":false,"required":["name","section","widgets"],
              "properties":{
                "name":{"type":"string"},
                "section":{"type":"string"},
                "widgets":{"type":"array","minItems":1,"maxItems":16,"items":{
                  "type":"object","additionalProperties":false,
                  "required":["key","version","title","interval","type"],
                  "properties":{
                    "key":{"type":"string"},
                    "version":{"type":"integer","minimum":1},
                    "title":{"type":"string"},
                    "interval":{"type":"string","enum":["total","day","week","month","hour"]},
                    "type":{"type":"string","enum":["auto","kpi","bar","line","table"]},
                    "groupBy":{"type":"string"},
                    "filter":{"type":"string","description":"An optional dimension key, without values."},
                    "calculation":{"type":"string","description":"Must match the pinned aggregation."},
                    "showGoal":{"type":"boolean"},
                    "comparePrevious":{"type":"boolean"},
                    "layout":{"type":"object","additionalProperties":false,
                      "required":["x","y","width","height"],
                      "properties":{
                        "x":{"type":"integer","minimum":0,"maximum":11},
                        "y":{"type":"integer","minimum":0,"maximum":1000},
                        "width":{"type":"integer","minimum":1,"maximum":12},
                        "height":{"type":"integer","minimum":1,"maximum":40}
                      }
                    }
                  }
                }}
              }
            }}
          }
        }
        """);
}
