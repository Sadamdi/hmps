#!/usr/bin/env bash
# Menyalin commit baru origin/main ke repo cermin yang riwayatnya berbeda, satu per satu, tanpa push paksa.
#   bash salin.sh <remote> [basis]          periksa dulu, tidak mengirim apa pun
#   KIRIM=1 bash salin.sh <remote> [basis]  kirim ke main cermin
# basis: commit origin yang terakhir disalin. Tanpa basis dicari commit yang isinya sama persis dengan main cermin.
# TAHAN="berkas berkas": pakai versi cermin untuk berkas ini selama isinya di origin masih sama dengan basis.
set -euo pipefail
R="${1:?sebutkan remote cerminnya}"
git fetch -q origin main && git fetch -q "$R" main
CERMIN="$(git rev-parse "$R/main")"
BASIS="${2:-}"
if [[ -z "$BASIS" ]]; then
	POHON="$(git rev-parse "$CERMIN^{tree}")"
	BASIS="$(git log origin/main --format='%H %T' | awk -v t="$POHON" '$2 == t && !k { k = $1 } END { print k }')"
	[[ -n "$BASIS" ]] || { echo "Isi cermin tidak sama dengan commit mana pun di origin. Sebutkan basisnya."; exit 1; }
fi
BASIS="$(git rev-parse "$BASIS")"
[[ -z "$(git rev-list --merges "$BASIS..origin/main")" ]] || { echo "Ada commit gabungan; salin dengan tangan."; exit 1; }
if git log "$BASIS..origin/main" --format='%an %ae %B' | grep -iE 'co-authored-by|noreply@|generated with'; then echo "Ada atribusi yang tidak boleh ikut."; exit 1; fi

export GIT_INDEX_FILE; GIT_INDEX_FILE="$(mktemp -u)"; trap 'rm -f "$GIT_INDEX_FILE"' EXIT
INDUK="$CERMIN"; N=0
for c in $(git rev-list --reverse "$BASIS..origin/main"); do
	git read-tree "$c"
	for f in ${TAHAN:-}; do
		[[ "$(git rev-parse "$c:$f")" == "$(git rev-parse "$BASIS:$f")" ]] && git update-index --cacheinfo "100644,$(git rev-parse "$CERMIN:$f"),$f"
	done
	INDUK="$(git show -s --format=%B "$c" | GIT_AUTHOR_NAME="$(git show -s --format=%an "$c")" GIT_AUTHOR_EMAIL="$(git show -s --format=%ae "$c")" \
		GIT_AUTHOR_DATE="$(git show -s --format=%aI "$c")" GIT_COMMITTER_NAME="$(git show -s --format=%cn "$c")" GIT_COMMITTER_EMAIL="$(git show -s --format=%ce "$c")" \
		GIT_COMMITTER_DATE="$(git show -s --format=%cI "$c")" git commit-tree "$(git write-tree)" -p "$INDUK")"
	N=$((N + 1))
done
[[ "$N" -gt 0 ]] || { echo "Sudah sama, tidak ada yang disalin."; exit 0; }
echo "$N commit siap: ${CERMIN:0:8} -> ${INDUK:0:8}"
git diff --quiet "$INDUK" origin/main && echo "Isi akhirnya sama persis dengan origin/main" || { echo "BERBEDA:"; git diff --stat "$INDUK" origin/main; exit 1; }
[[ "${KIRIM:-}" == 1 ]] || { echo "Belum dikirim. Ulangi dengan KIRIM=1."; exit 0; }
git push "$R" "$INDUK:refs/heads/main"
