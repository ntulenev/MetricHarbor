# Analytics

## Statistical metrics

Choose a calculation under **Metrics → New metric**. Test it before saving. To
compare categories, choose a dimension under **Allowed dimensions** and group by
that dimension in a widget or the saved metric preview.

Calculations use the selected period, time zone and filters before grouping.
Changing the period recomputes from observations. A prepared field cannot
supply raw observations for statistical metrics.

| Aggregation | Inputs | Meaning |
| --- | --- | --- |
| `countDistinct` | `valueField` | Count distinct non-null scalar values. Text comparisons are case sensitive. |
| `median`, `p50`, `p75`, `p90`, `p95`, `p99` | Numeric `valueField` | Ignore missing values and interpolate at (count − 1) × fraction in sorted order. |
| `weightedAvg` | Numeric `valueField` and distinct `weightField` | Sum of products divided by sum of weights for complete pairs. Negative weights on complete pairs return `negative_weight`. |
| `countIf` | `condition`, no value field | Count matching observations. |
| `sumIf` | Numeric `valueField` and `condition` | Sum matching numeric observations. |
| `percentOfTotal` | Numeric `valueField` and unit `%` | Group sum as a percentage of the filtered bucket sum. Without grouping a nonzero sum gives 100%. |

Use `"condition":{"field":"region","equalsValue":"West"}` for a typed exact match.
No matches in an observed group give zero. No observations produce no point.
Missing measurements and zero denominators produce no numeric result.
Use the same keys with the REST metric editor and read a published version
through `query_metric` or `get_widget_data` on the client MCP endpoint.
