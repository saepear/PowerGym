use super::*;
use chrono::{Datelike, Days};

const ACCESS: &[&str] = &["at", "name", "status", "reason", "source", "note"];
const AUDIT: &[&str] = &["at", "actor", "name", "target"];

pub fn fields(kind: &str) -> Result<&'static [&'static str]> {
    match kind {
        "access" => Ok(ACCESS),
        "audit" => Ok(AUDIT),
        _ => Err("Historial no disponible".into()),
    }
}
fn text(v: &V) -> String {
    match v {
        V::Null => String::new(),
        V::String(x) => x.clone(),
        other => other.to_string(),
    }
}
fn next(d: NaiveDate) -> NaiveDate {
    d.checked_add_days(Days::new(1)).unwrap_or(d)
}
// Mirrors the client normalize(): lowercase without diacritics.
pub fn fold(value: &str) -> String {
    value
        .chars()
        .flat_map(|c| c.to_lowercase())
        .map(|c| match c {
            'á' | 'à' | 'ä' | 'â' | 'ã' | 'å' => 'a',
            'é' | 'è' | 'ë' | 'ê' => 'e',
            'í' | 'ì' | 'ï' | 'î' => 'i',
            'ó' | 'ò' | 'ö' | 'ô' | 'õ' => 'o',
            'ú' | 'ù' | 'ü' | 'û' => 'u',
            'ñ' => 'n',
            'ç' => 'c',
            other => other,
        })
        .collect()
}
async fn distinct(db: &mut SqliteConnection, kind: &str, col: &str) -> Result<Vec<String>> {
    sqlx::query_scalar::<_, String>(&format!(
        "SELECT DISTINCT CAST(json_extract(data,'$.{col}') AS TEXT) FROM records WHERE kind=? AND json_extract(data,'$.{col}') IS NOT NULL AND json_extract(data,'$.{col}')<>'' ORDER BY 1"
    ))
    .bind(kind)
    .fetch_all(&mut *db)
    .await
    .map_err(err)
}
async fn facets(db: &mut SqliteConnection, kind: &str) -> Result<V> {
    let mut out = serde_json::Map::new();
    let cols: &[&str] = if kind == "access" {
        &["source", "status"]
    } else {
        &["actor"]
    };
    for col in cols {
        out.insert(col.to_string(), json!(distinct(db, kind, col).await?));
    }
    Ok(V::Object(out))
}
pub async fn page(db: &mut SqliteConnection, kind: &str, v: &V) -> Result<V> {
    let cols = fields(kind)?;
    let query = fold(s(v, "q"));
    let from = if s(v, "from").is_empty() {
        None
    } else {
        Some(day(s(v, "from"))?)
    };
    let to = if s(v, "to").is_empty() {
        None
    } else {
        Some(day(s(v, "to"))?)
    };
    let member = v["member"].as_i64();
    if member.is_some() && kind != "access" {
        return Err("Filtro inválido".into());
    }
    let mut filters: Vec<(&str, String)> = vec![];
    if let Some(map) = v["filters"].as_object() {
        for (key, value) in map {
            let field = cols.iter().find(|c| **c == key).ok_or("Filtro inválido")?;
            let value = text(value);
            if !value.is_empty() {
                filters.push((field, value));
            }
        }
    }
    let sort = s(v, "sort");
    if !sort.is_empty() && sort != "id" && !cols.contains(&sort) {
        return Err("Orden inválido".into());
    }
    let asc = s(v, "dir") == "asc";
    let size = v["size"].as_u64().unwrap_or(10).clamp(1, 200) as usize;
    let index = v["page"].as_u64().unwrap_or(0) as usize;
    let all = v["all"] == true;
    let mut scope = String::from("kind=?");
    let mut range = vec![kind.to_string()];
    if let Some(f) = from {
        scope += " AND json_extract(data,'$.at')>=?";
        range.push(f.to_string());
    }
    if let Some(t) = to {
        scope += " AND json_extract(data,'$.at')<?";
        range.push(next(t).to_string());
    }
    let total: i64 = sqlx::query_scalar("SELECT count(*) FROM records WHERE kind=?")
        .bind(kind)
        .fetch_one(&mut *db)
        .await
        .map_err(err)?;
    if query.is_empty()
        && filters.is_empty()
        && member.is_none()
        && !asc
        && (sort.is_empty() || sort == "id")
    {
        let mut sql = format!(
            "SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE {scope} ORDER BY id DESC"
        );
        if !all {
            sql += " LIMIT ? OFFSET ?";
        }
        let mut q = sqlx::query_scalar::<_, String>(&sql);
        for value in &range {
            q = q.bind(value);
        }
        if !all {
            q = q.bind(size as i64).bind((index * size) as i64);
        }
        let list = q
            .fetch_all(&mut *db)
            .await
            .map_err(err)?
            .iter()
            .map(|x| serde_json::from_str(x).map_err(err))
            .collect::<Result<Vec<V>>>()?;
        return Ok(json!({"rows":list,"total":total,"filtered":total,"facets":facets(db, kind).await?}));
    }
    let sql = format!(
        "SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE {scope} ORDER BY id DESC"
    );
    let mut q = sqlx::query_scalar::<_, String>(&sql);
    for value in &range {
        q = q.bind(value);
    }
    let mut list = q
        .fetch_all(&mut *db)
        .await
        .map_err(err)?
        .iter()
        .map(|x| serde_json::from_str(x).map_err(err))
        .collect::<Result<Vec<V>>>()?;
    if let Some(id) = member {
        list.retain(|x| n(x, "member") == id);
    }
    if !filters.is_empty() {
        list.retain(|x| filters.iter().all(|(k, want)| text(&x[*k]) == *want));
    }
    if !query.is_empty() {
        list.retain(|x| cols.iter().any(|c| fold(&text(&x[*c])).contains(&query)));
    }
    list.sort_by(|a, b| {
        let order = match sort {
            "" | "id" => n(a, "id").cmp(&n(b, "id")),
            k => match (&a[k], &b[k]) {
                (V::Number(x), V::Number(y)) => x.as_i64().cmp(&y.as_i64()),
                _ => text(&a[k]).cmp(&text(&b[k])),
            },
        };
        let order = if asc { order } else { order.reverse() };
        order.then_with(|| n(b, "id").cmp(&n(a, "id")))
    });
    let filtered = list.len();
    let rows: Vec<V> = if all {
        list
    } else {
        list.into_iter().skip(index * size).take(size).collect()
    };
    let facets = if member.is_none() {
        facets(db, kind).await?
    } else {
        json!({})
    };
    Ok(json!({"rows":rows,"total":total,"filtered":filtered,"facets":facets}))
}

// Only the last entry/exit per member stays in memory for gate decisions.
pub async fn gate_state(db: &mut SqliteConnection) -> Result<Vec<V>> {
    sqlx::query_scalar::<_, String>(
        "SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE id IN (SELECT MAX(id) FROM records WHERE kind='access' AND json_extract(data,'$.status') IN ('Entrada','Salida') GROUP BY json_extract(data,'$.member')) ORDER BY id DESC",
    )
    .fetch_all(&mut *db)
    .await
    .map_err(err)?
    .iter()
    .map(|x| serde_json::from_str(x).map_err(err))
    .collect()
}
pub async fn recent(db: &mut SqliteConnection, limit: i64) -> Result<Vec<V>> {
    sqlx::query_scalar::<_, String>(
        "SELECT json_set(data,'$.id',id,'$.kind',kind) FROM records WHERE kind='access' ORDER BY id DESC LIMIT ?",
    )
    .bind(limit)
    .fetch_all(&mut *db)
    .await
    .map_err(err)?
    .iter()
    .map(|x| serde_json::from_str(x).map_err(err))
    .collect()
}
pub async fn last_entries(db: &mut SqliteConnection) -> Result<std::collections::HashMap<i64, String>> {
    let found: Vec<(Option<i64>, Option<String>)> = sqlx::query_as(
        "SELECT json_extract(data,'$.member'), json_extract(data,'$.at') FROM records WHERE id IN (SELECT MAX(id) FROM records WHERE kind='access' AND json_extract(data,'$.status')='Entrada' GROUP BY json_extract(data,'$.member'))",
    )
    .fetch_all(&mut *db)
    .await
    .map_err(err)?;
    Ok(found
        .into_iter()
        .filter_map(|(member, at)| Some((member?, at?)))
        .collect())
}
pub async fn rev(db: &mut SqliteConnection) -> Result<i64> {
    sqlx::query_scalar("SELECT coalesce(MAX(id),0) FROM records")
        .fetch_one(&mut *db)
        .await
        .map_err(err)
}
pub async fn summary(db: &mut SqliteConnection, today: NaiveDate) -> Result<V> {
    let today_s = today.to_string();
    let tomorrow = next(today);
    let month_start = NaiveDate::from_ymd_opt(today.year(), today.month(), 1).unwrap_or(today);
    let next_month = if month_start.month() == 12 {
        NaiveDate::from_ymd_opt(month_start.year() + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(month_start.year(), month_start.month() + 1, 1)
    }
    .unwrap_or(month_start);
    let week_start = today.checked_sub_days(Days::new(6)).unwrap_or(today);
    let (mut today_in, mut today_out, mut today_denied) = (0i64, 0i64, 0i64);
    let statuses: Vec<(Option<String>, i64)> = sqlx::query_as(
        "SELECT json_extract(data,'$.status'), count(*) FROM records WHERE kind='access' AND json_extract(data,'$.at')>=? AND json_extract(data,'$.at')<? GROUP BY 1",
    )
    .bind(&today_s)
    .bind(tomorrow.to_string())
    .fetch_all(&mut *db)
    .await
    .map_err(err)?;
    for (status, count) in statuses {
        match status.as_deref() {
            Some("Entrada") => today_in = count,
            Some("Salida") => today_out = count,
            Some("Denegado") => today_denied = count,
            _ => {}
        }
    }
    let (mut daily, mut week, mut month) = (vec![0i64; 12], vec![0i64; 12], vec![0i64; 12]);
    let mut heat = [[0i64; 24]; 7];
    let start = if week_start < month_start {
        week_start
    } else {
        month_start
    };
    let grouped: Vec<(Option<String>, Option<String>, i64)> = sqlx::query_as(
        "SELECT substr(json_extract(data,'$.at'),1,10), substr(json_extract(data,'$.at'),12,2), count(*) FROM records WHERE kind='access' AND json_extract(data,'$.status')='Entrada' AND json_extract(data,'$.at')>=? AND json_extract(data,'$.at')<? GROUP BY 1,2",
    )
    .bind(start.to_string())
    .bind(tomorrow.to_string())
    .fetch_all(&mut *db)
    .await
    .map_err(err)?;
    for (date_raw, hour_raw, count) in grouped {
        let (Some(date_raw), Some(hour_raw)) = (date_raw, hour_raw) else {
            continue;
        };
        let Ok(date) = day(&date_raw) else { continue };
        let Ok(hour) = hour_raw.parse::<usize>() else {
            continue;
        };
        if hour >= 24 {
            continue;
        }
        let bucket = hour / 2;
        if date_raw == today_s {
            daily[bucket] += count;
        }
        if date >= week_start && date <= today {
            week[bucket] += count;
        }
        if date >= month_start && date < next_month {
            month[bucket] += count;
            heat[date.weekday().num_days_from_monday() as usize][hour] += count;
        }
    }
    let attendance: Vec<(Option<i64>, i64)> = sqlx::query_as(
        "SELECT json_extract(data,'$.member'), count(*) FROM records WHERE kind='access' AND json_extract(data,'$.status')='Entrada' AND json_extract(data,'$.at')>=? AND json_extract(data,'$.at')<? GROUP BY 1",
    )
    .bind(month_start.to_string())
    .bind(next_month.to_string())
    .fetch_all(&mut *db)
    .await
    .map_err(err)?;
    let mut map = serde_json::Map::new();
    for (member, count) in attendance {
        if let Some(member) = member {
            map.insert(member.to_string(), count.into());
        }
    }
    Ok(json!({
        "today": {"in":today_in,"out":today_out,"denied":today_denied},
        "visits": {"today":daily,"week":week,"month":month},
        "heat": heat,
        "attendance": map,
    }))
}
