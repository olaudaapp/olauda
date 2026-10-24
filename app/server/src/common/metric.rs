//! The points of a metric's time series, as the superadmin charts take them.

use serde::Serialize;
use std::collections::HashMap;
use utoipa::ToSchema;

/// One sample of a time series: when it was taken, in Unix seconds, and its
/// value, which is `null` where there is no number and charts show a gap.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, ToSchema)]
pub struct MetricPoint {
    pub timestamp: i64,
    pub value: Option<f64>,
}

/// `count` points on a grid of buckets `step_secs` wide, the first one
/// `first_bucket` steps after the epoch. A bucket missing from `values` is a gap.
pub fn grid_points(
    first_bucket: i64,
    step_secs: i64,
    count: u32,
    values: &HashMap<i64, f64>,
) -> Vec<MetricPoint> {
    (0..i64::from(count))
        .map(|offset| {
            let bucket = first_bucket + offset;
            MetricPoint {
                timestamp: bucket * step_secs,
                value: values.get(&bucket).copied(),
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn places_values_on_their_buckets_and_leaves_gaps() {
        let values = HashMap::from([(10, 3.5), (12, 7.0)]);

        assert_eq!(
            grid_points(10, 15, 4, &values),
            vec![
                MetricPoint {
                    timestamp: 150,
                    value: Some(3.5)
                },
                MetricPoint {
                    timestamp: 165,
                    value: None
                },
                MetricPoint {
                    timestamp: 180,
                    value: Some(7.0)
                },
                MetricPoint {
                    timestamp: 195,
                    value: None
                },
            ]
        );
    }
}
