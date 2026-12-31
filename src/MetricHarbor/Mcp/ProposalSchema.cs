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
    internal static JsonElement Definition() => _schema;

    private static readonly JsonElement _schema = JsonSerializer.Deserialize<JsonElement>("""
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
                "compact":{"type":"boolean"},
                "syncFilters":{"type":"boolean"},
                "subtitle":{"type":"string","maxLength":160},
                "tables":{"type":"string","enum":["hidden","shown"]},
                "visibility":{"type":"string","enum":["records","collapsed"]},
                "year":{"type":"integer","minimum":1,"maximum":9999},
                "panel":{"type":"object","additionalProperties":false,"required":["title","defaultTab"],
                  "properties":{
                    "title":{"type":"string"},"defaultTab":{"type":"string"},"help":{"type":"string"},
                    "totals":{"type":"boolean"},
                    "mode":{"type":"string","enum":["matrix","grouped","stack"]}
                  }
                },
                "blocks":{"type":"array","maxItems":12,"items":{
                  "type":"object","additionalProperties":false,"required":["kind","placement","text"],
                  "properties":{
                    "kind":{"type":"string","enum":["description","text","info","warning","success"]},
                    "placement":{"type":"string","enum":["above","below"]},
                    "text":{"type":"string","maxLength":4000}
                  }
                }},
                "widgets":{"type":"array","minItems":1,"maxItems":16,"items":{
                  "type":"object","additionalProperties":false,
                  "required":["key","version","title","interval","type"],
                  "properties":{
                    "key":{"type":"string"},
                    "version":{"type":"integer","minimum":1},
                    "title":{"type":"string"},
                    "interval":{"type":"string","enum":["total","day","week","month","hour"]},
                    "type":{"type":"string","enum":[
                      "auto","kpi","bar","line","stackedBar","heatmap","dualAxis","table",
                      "ring","shareBar","availability","quarterBar","labelBar"]},
                    "tab":{"type":"string"},
                    "caption":{"type":"string","maxLength":160},
                    "featured":{"type":"boolean"},
                    "wholeMonths":{"type":"boolean"},
                    "emptyDisplay":{"type":"string","enum":["compact","guidance"]},
                    "analysis":{"type":"object","additionalProperties":false,"properties":{
                      "mode":{"type":"string","enum":["previousWeek","previousMonth","previousYear",
                        "rolling7","rolling30","rolling90","cumulative"]},
                      "sparkline":{"type":"boolean"},
                      "weekdays":{"type":"array","minItems":1,"maxItems":7,"uniqueItems":true,
                        "items":{"type":"integer","minimum":1,"maximum":7}},
                      "holidays":{"type":"array","maxItems":366,"uniqueItems":true,
                        "items":{"type":"string","format":"date"}}}},
                    "record":{"type":"integer","minimum":0},
                    "columns":{"type":"array","minItems":2,"maxItems":8,"items":{"type":"string"}},
                    "filters":{"type":"array","items":{"type":"string"}},
                    "rightAxis":{"type":"object","additionalProperties":false,
                      "required":["key","version"],
                      "properties":{
                        "key":{"type":"string"},
                        "version":{"type":"integer","minimum":1}
                      }
                    },
                    "groupBy":{"type":"string"},
                    "filter":{"type":"string","description":"An optional dimension key, without values."},
                    "calculation":{"type":"string","description":"Must match the pinned aggregation."},
                    "showGoal":{"type":"boolean"},
                    "comparePrevious":{"type":"boolean"},
                    "annotations":{"type":"array","maxItems":32,"items":{
                      "type":"object","additionalProperties":false,
                      "required":["kind","from","title","text"],
                      "properties":{
                        "kind":{"type":"string","enum":["release","incident","maintenance","note"]},
                        "from":{"type":"string","format":"date"},
                        "through":{"type":"string","format":"date"},
                        "hour":{"type":"integer","minimum":0,"maximum":23},
                        "group":{"type":"string","maxLength":256},
                        "title":{"type":"string","maxLength":160},
                        "text":{"type":"string","maxLength":600}
                      }
                    }},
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
