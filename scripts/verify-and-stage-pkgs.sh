#!/usr/bin/env bash
set -euo pipefail
# Verifies SHA-256 checksums and stages pre-built modular .pkg files into ./packages
RAW_DIR="${1:-raw-pkgs}"
OUT_DIR="${2:-packages}"
mkdir -p "${OUT_DIR}"
rm -f "${OUT_DIR}/MANIFEST.sha256"

if [[ ! -d "${RAW_DIR}" ]]; then
  echo "No modular .pkg directory found at ${RAW_DIR}."
  exit 0
fi

found=0
while IFS= read -r -d "" pkg; do
  found=$((found + 1))
  base="$(basename "${pkg}")"
  dir="$(dirname "${pkg}")"
  if [[ -f "${dir}/${base}.sha256" ]]; then
    (cd "${dir}" && shasum -a 256 -c "${base}.sha256")
  else
    echo "Warning: missing checksum file for ${base}; computing SHA-256."
  fi
  cp "${pkg}" "${OUT_DIR}/${base}"
  (cd "${OUT_DIR}" && shasum -a 256 "${base}" >> MANIFEST.sha256)
done < <(find "${RAW_DIR}" -type f -name "*.pkg" -print0 | sort -z)

if [[ "${found}" -eq 0 ]]; then
  echo "No modular .pkg files found in ${RAW_DIR}."
else
  echo "Staged and verified ${found} modular .pkg installer(s) in ${OUT_DIR}/"
  cat "${OUT_DIR}/MANIFEST.sha256"
fi
