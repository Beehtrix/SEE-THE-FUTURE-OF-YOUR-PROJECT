//! Journal technique local.
//!
//! En release Windows, stderr n'existe pas : sans fichier, un plantage du
//! sidecar ou du shell ne laisse aucune trace. Le journal reste sur la
//! machine, borné (rotation à 2 Mo, une archive) et sans dossier personnel.
//! Les lignes du sidecar sont déjà nettoyées des secrets côté Python ; celles
//! de l'interface le sont côté TypeScript avant l'envoi.

use std::{
    collections::VecDeque,
    fs::{self, File, OpenOptions},
    io::{BufRead, BufReader, Write},
    path::PathBuf,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

const MAX_BYTES: u64 = 2 * 1024 * 1024;
const MAX_LINE: usize = 4_000;
const FILE_NAME: &str = "desktop.log";

struct Sink {
    path: PathBuf,
    file: File,
    written: u64,
    home: Option<String>,
}

static SINK: Mutex<Option<Sink>> = Mutex::new(None);

pub fn init(dir: PathBuf) -> Result<(), String> {
    fs::create_dir_all(&dir).map_err(|error| format!("dossier du journal: {error}"))?;
    let path = dir.join(FILE_NAME);
    let file = open(&path)?;
    let written = file.metadata().map(|meta| meta.len()).unwrap_or(0);
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .ok()
        .filter(|home| home.len() > 1);
    let mut sink = SINK.lock().map_err(|error| error.to_string())?;
    *sink = Some(Sink {
        path,
        file,
        written,
        home,
    });
    Ok(())
}

fn open(path: &PathBuf) -> Result<File, String> {
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .map_err(|error| format!("ouverture du journal: {error}"))
}

pub fn write(source: &str, level: &str, message: &str) {
    eprintln!("[{source}] {message}");
    let Ok(mut guard) = SINK.lock() else {
        return;
    };
    let Some(sink) = guard.as_mut() else {
        return;
    };
    let mut text: String = message.chars().take(MAX_LINE).collect();
    if let Some(home) = &sink.home {
        text = text.replace(home.as_str(), "~");
    }
    let text = text.replace(['\r', '\n'], " ");
    let line = format!("{} {level:<5} [{source}] {text}\n", timestamp());
    if sink.written + line.len() as u64 > MAX_BYTES {
        rotate(sink);
    }
    if sink.file.write_all(line.as_bytes()).is_ok() {
        sink.written += line.len() as u64;
    }
}

fn rotate(sink: &mut Sink) {
    let archive = sink.path.with_extension("log.1");
    let _ = sink.file.flush();
    let _ = fs::remove_file(&archive);
    let _ = fs::rename(&sink.path, &archive);
    if let Ok(file) = open(&sink.path) {
        sink.file = file;
        sink.written = 0;
    }
}

/// Dernières lignes du journal courant, pour l'export de diagnostic.
pub fn tail(max_lines: usize) -> Vec<String> {
    let path = match SINK.lock() {
        Ok(guard) => match guard.as_ref() {
            Some(sink) => sink.path.clone(),
            None => return Vec::new(),
        },
        Err(_) => return Vec::new(),
    };
    let Ok(file) = File::open(path) else {
        return Vec::new();
    };
    let mut lines = VecDeque::with_capacity(max_lines);
    for line in BufReader::new(file).lines().map_while(Result::ok) {
        if lines.len() == max_lines {
            lines.pop_front();
        }
        lines.push_back(line);
    }
    lines.into()
}

fn timestamp() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let seconds = now.as_secs();
    let (year, month, day) = civil_from_days((seconds / 86_400) as i64);
    let rest = seconds % 86_400;
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rest / 3_600,
        (rest % 3_600) / 60,
        rest % 60,
        now.subsec_millis()
    )
}

/// Conversion jours depuis 1970 → date grégorienne (algorithme de H. Hinnant).
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let year = yoe + era * 400 + i64::from(month <= 2);
    (year, month, day)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_known_dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(19_723), (2024, 1, 1));
        assert_eq!(civil_from_days(20_797), (2026, 12, 10));
    }
}
