#!/bin/sh
# Balance experiments, from the beginning. Usage (from the repo root):
#   sh docs/balance-experiments/diag3.sh <new empty work directory>
# Builds a scratch copy of the repo there (packages/ in the repo is never touched), adds the
# TWEAK / OVR_<faction> switches to the copy's tournament test, and plays every variant.
# Results: <work>/results.txt (and one .txt/.json per cell in <work>/out). About 80 minutes.
[ -n "$1" ] || { echo "usage: $0 <work directory>"; exit 1; }
REPO=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$1" && WORK=$(cd "$1" && pwd) || exit 1
case "$WORK/" in "$REPO"/*) echo "the work directory must be outside the repo"; exit 1 ;; esac
LAB="$WORK/lab"; OUT="$WORK/out"; mkdir -p "$OUT"
rsync -a --delete --exclude .git --exclude apps/client/public --exclude assets-incoming \
  --exclude apps/client/dist "$REPO/" "$LAB/" || exit 1
(cd "$LAB" && patch -p1 < "$REPO/docs/balance-experiments/lab.patch") || exit 1
[ "$2" = setup-only ] && exit 0

# Nothing may leak between variants: each one gets its settings through `env`.
# (A `VAR=x some_function` in sh leaves VAR set afterwards, which spoiled the first rounds.)
unset TWEAK OVR_human OVR_orc FIRST WAVES

# cell <name> <personality>: Human vs Orc, both maps, 12 seeds from both corners, no waves.
cat > "$WORK/cell.sh" <<CELL
cd "$LAB/packages/sim" || exit 1
for map in skirmish shrine-isles; do
  f="$OUT/\$1-\$2-\$map"
  node scripts/tournament.mjs faction:human:orc:normal:\$2:\$2 --seeds 12 --first-seed \${FIRST:-1} --jobs \${JOBS:-8} --map \$map --json \$f.json > \$f.txt 2>&1 || echo FAILED \$f
  echo "\$1 \$2 \$map: \$(head -n 1 \$f.txt | sed 's/^faction[^ ]* *//') [TWEAK=\$TWEAK OVR_h=\$OVR_human OVR_o=\$OVR_orc FIRST=\$FIRST]"
done
CELL
V="sh $WORK/cell.sh"

{
for p in balanced aggressive defensive; do env FIRST=13 $V base13 $p; done
env OVR_orc='{"off":["heroes"]}' $V orc-noheroes aggressive
env OVR_human='{"off":["heroes"]}' $V h-noheroes aggressive
env OVR_orc='{"off":["research"]}' $V orc-noresearch aggressive
env OVR_human='{"off":["research"]}' $V h-noresearch aggressive
env OVR_human='{"personality":{"army":{"frontline":5,"pike":2,"ranged":4}}}' $V h-fewspears aggressive
env OVR_human='{"personality":{"towerUpgrade":null,"maxUpgrades":0}}' $V h-notowerup defensive
env OVR_human='{"personality":{"research":["forgedBlades1","fletching1","chainMail1","masonry","mechanics","engineering","ballistics","reinforcedMasonry1","towerGarrison1","reinforcedMasonry2","towerGarrison2","fletching2","cropRotation"]}}' $V h-armyfirst defensive
env TWEAK='AI_PERSONALITIES.defensive.air=1' $V air1 defensive
env TWEAK='AI_PERSONALITIES.defensive.air=0' $V air0 defensive
for p in aggressive defensive balanced; do
  env TWEAK='UNITS.brute.combat.health=220' $V brute-hp220 $p
  env TWEAK='UNITS.spearman.combat.attack.damage=11' $V spear-dmg11 $p
  env TWEAK='ABILITIES.warCry.effects.0.factor=1.25;ABILITIES.lightning.effects.0.amount=65' $V orc-spells $p
done
echo DIAG3 DONE
} 2>&1 | tee "$WORK/results.txt"
