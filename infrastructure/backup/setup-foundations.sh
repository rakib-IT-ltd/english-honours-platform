#!/usr/bin/env bash
# EHP backup foundations (build step 2 of docs/BACKUP_ARCHITECTURE.md, section 13).
#
# Creates, in the Google Cloud project "ehp-backups" ONLY:
#   - a private bucket in Singapore (public access prevention, uniform access, 30-day soft delete,
#     14-day UNLOCKED retention policy, lifecycle rules for daily/weekly/monthly copies)
#   - a Cloud KMS key ring and one encryption key (90-day rotation, 30-day destroy delay)
#   - three service accounts (sa-backup, sa-verify, sa-scheduler) with least-privilege access
#   - data-access audit logging for Cloud Storage and Cloud KMS
#
# It does NOT create: jobs, schedules, secrets, alerts, service-account keys, or any retention LOCK.
# It contains no secret and creates none. It never touches any project other than ehp-backups.
#
# Modes (nothing is changed unless --apply is given AND you type the project ID to confirm):
#   --plan   (default) run the safety checks, show every change that WOULD be made
#   --apply  make the changes (idempotent: safe to run again)
#   --check  read-only report of the resulting settings, for you to review
#
# Usage (in Google Cloud Shell, signed in as the OWNER account):
#   export EHP_OWNERS="owner-one@gmail.com,owner-two@gmail.com"
#   bash infrastructure/backup/setup-foundations.sh --project ehp-backups            # plan
#   bash infrastructure/backup/setup-foundations.sh --project ehp-backups --apply    # apply
#   bash infrastructure/backup/setup-foundations.sh --project ehp-backups --check    # report

set -euo pipefail

# ---------------------------------------------------------------- fixed settings (not secrets)
readonly EXPECTED_PROJECT_ID="ehp-backups"
readonly APP_FIREBASE_PROJECT_ID="department-of-english-71620" # the application: never touched
readonly REGION="asia-southeast1"
readonly KEYRING="ehp-backup-ring"
readonly KEY="backup-key"
readonly SA_BACKUP="sa-backup"
readonly SA_VERIFY="sa-verify"
readonly SA_SCHEDULER="sa-scheduler"
readonly ROTATION_DAYS=90
readonly DESTROY_DELAY="30d"
readonly SOFT_DELETE="30d"
readonly RETENTION_ISO="P14D" # unlocked; locking is a separate, later decision (ADR 0010)

MODE="plan"
PROJECT_ID=""

usage() {
  sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-2}"
}

die() {
  echo "STOP: $*" >&2
  exit 1
}

while [ $# -gt 0 ]; do
  case "$1" in
    --plan) MODE="plan" ;;
    --apply) MODE="apply" ;;
    --check) MODE="check" ;;
    --project)
      shift
      PROJECT_ID="${1:-}"
      ;;
    -h | --help) usage 0 ;;
    *) die "unknown option: $1 (use --help)" ;;
  esac
  shift
done

# ---------------------------------------------------------------- guard 1: the right project, nothing else
[ -n "$PROJECT_ID" ] || die "give the project explicitly: --project $EXPECTED_PROJECT_ID"
if [ "$PROJECT_ID" = "$APP_FIREBASE_PROJECT_ID" ]; then
  die "'$APP_FIREBASE_PROJECT_ID' is the application's Firebase project. Backups must never be set up there."
fi
[ "$PROJECT_ID" = "$EXPECTED_PROJECT_ID" ] || die "this script only works on '$EXPECTED_PROJECT_ID', not '$PROJECT_ID'."

command -v gcloud >/dev/null || die "gcloud is not installed (use Google Cloud Shell)."
command -v python3 >/dev/null || die "python3 is required."

CONFIGURED_PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
[ "$CONFIGURED_PROJECT" = "$EXPECTED_PROJECT_ID" ] ||
  die "gcloud's current project is '${CONFIGURED_PROJECT:-unset}'. Run: gcloud config set project $EXPECTED_PROJECT_ID"

# ---------------------------------------------------------------- guard 2: who is running this
[ -n "${EHP_OWNERS:-}" ] || die 'set EHP_OWNERS first, e.g. export EHP_OWNERS="owner-one@gmail.com,owner-two@gmail.com"'
OWNERS_LC="$(printf '%s' "$EHP_OWNERS" | tr '[:upper:]' '[:lower:]' | tr -d ' ')"
IFS=',' read -r -a OWNER_LIST <<<"$OWNERS_LC"
[ "${#OWNER_LIST[@]}" -eq 2 ] || die "EHP_OWNERS must list exactly two accounts (the owner and the break-glass account)."
[ "${OWNER_LIST[0]}" != "${OWNER_LIST[1]}" ] || die "EHP_OWNERS lists the same account twice."

ACTIVE_ACCOUNT="$(gcloud auth list --filter=status:ACTIVE --format='value(account)' 2>/dev/null | head -n1 | tr '[:upper:]' '[:lower:]')"
[ -n "$ACTIVE_ACCOUNT" ] || die "no active gcloud account. Sign in first."
case ",$OWNERS_LC," in
  *",$ACTIVE_ACCOUNT,"*) ;;
  *) die "you are signed in as '$ACTIVE_ACCOUNT', which is not one of the two owner accounts." ;;
esac

PROJECT_STATE="$(gcloud projects describe "$PROJECT_ID" --format='value(lifecycleState)' 2>/dev/null || true)"
[ "$PROJECT_STATE" = "ACTIVE" ] || die "cannot read project '$PROJECT_ID' (state: ${PROJECT_STATE:-unreadable}). Is this the owner account?"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
readonly BUCKET="ehp-backups-${PROJECT_NUMBER}"

# ---------------------------------------------------------------- guard 3: only the two owners have access
echo "== Safety checks on project $PROJECT_ID (number $PROJECT_NUMBER) =="
POLICY_FILE="$(mktemp)"
trap 'rm -f "$POLICY_FILE" "${LIFECYCLE_FILE:-}"' EXIT
gcloud projects get-iam-policy "$PROJECT_ID" --format=json >"$POLICY_FILE"

python3 - "$POLICY_FILE" "$OWNERS_LC" <<'PY' || exit 1
import json, sys

policy = json.load(open(sys.argv[1]))
expected = {"user:" + e for e in sys.argv[2].split(",")}
bad = []
owners = set()
service_accounts = set()
editors = set()
for b in policy.get("bindings", []):
    for m in b.get("members", []):
        if b["role"] == "roles/owner":
            owners.add(m)
        if b["role"] == "roles/editor":
            editors.add(m)
        if m.startswith("serviceAccount:"):
            service_accounts.add(m)
        elif m not in expected:
            bad.append((b["role"], m))
if owners != expected:
    print("STOP: the project's Owners are %s, expected exactly %s." % (sorted(owners), sorted(expected)), file=sys.stderr)
    sys.exit(1)
if bad:
    for role, m in bad:
        print("STOP: unexpected principal %s holds %s on the project." % (m, role), file=sys.stderr)
    sys.exit(1)
if editors:
    print("STOP: Editor role is granted to %s; remove it (design: no broad roles)." % sorted(editors), file=sys.stderr)
    sys.exit(1)
print("  ok: exactly the two expected Owners, no other people, groups or public principals.")
print("  service accounts present now: %s" % (sorted(service_accounts) or "none"))
PY

# ---------------------------------------------------------------- helpers
# Prints a command readably: plain words stay plain, anything else is single-quoted.
quoted() {
  local a
  for a in "$@"; do
    if [[ "$a" =~ ^[A-Za-z0-9_./:=@,+-]+$ ]]; then
      printf '%s ' "$a"
    else
      printf "'%s' " "${a//\'/\'\\\'\'}"
    fi
  done
}

# Shows a change; executes it only in --apply mode.
run() {
  if [ "$MODE" = "apply" ]; then
    echo "  + $(quoted "$@")"
    "$@"
  else
    echo "  [would run] $(quoted "$@")"
  fi
}

# Same, but retries: a freshly created service account can take a few seconds to be visible to IAM.
run_retry() {
  if [ "$MODE" != "apply" ]; then
    echo "  [would run] $(quoted "$@")"
    return 0
  fi
  echo "  + $(quoted "$@")"
  local n=0
  until "$@"; do
    n=$((n + 1))
    [ "$n" -lt 6 ] || die "command kept failing: $(quoted "$@")"
    echo "    not ready yet, retrying in 10 s ($n/5)"
    sleep 10
  done
}

sa_email() { echo "$1@${PROJECT_ID}.iam.gserviceaccount.com"; }

sa_exists() { gcloud iam service-accounts describe "$(sa_email "$1")" --project "$PROJECT_ID" >/dev/null 2>&1 </dev/null; }
keyring_exists() { gcloud kms keyrings describe "$KEYRING" --location "$REGION" --project "$PROJECT_ID" >/dev/null 2>&1 </dev/null; }
key_exists() { gcloud kms keys describe "$KEY" --keyring "$KEYRING" --location "$REGION" --project "$PROJECT_ID" >/dev/null 2>&1 </dev/null; }
bucket_exists() { gcloud storage buckets describe "gs://$BUCKET" --project "$PROJECT_ID" >/dev/null 2>&1 </dev/null; }

# ---------------------------------------------------------------- --check: read-only report
if [ "$MODE" = "check" ]; then
  echo
  echo "== Report (read-only) =="
  echo "-- bucket gs://$BUCKET"
  gcloud storage buckets describe "gs://$BUCKET" --project "$PROJECT_ID" \
    --format='yaml(location,storage_class,uniform_bucket_level_access,public_access_prevention,soft_delete_policy,retention_policy,lifecycle_config)' || echo "  (bucket not found)"
  echo "-- bucket access"
  gcloud storage buckets get-iam-policy "gs://$BUCKET" --project "$PROJECT_ID" --format='yaml(bindings)' || true
  echo "-- key"
  gcloud kms keys describe "$KEY" --keyring "$KEYRING" --location "$REGION" --project "$PROJECT_ID" \
    --format='yaml(name,purpose,rotationPeriod,nextRotationTime,destroyScheduledDuration,primary.protectionLevel,primary.state)' || echo "  (key not found)"
  echo "-- key access"
  gcloud kms keys get-iam-policy "$KEY" --keyring "$KEYRING" --location "$REGION" --project "$PROJECT_ID" --format='yaml(bindings)' || true
  echo "-- service accounts"
  gcloud iam service-accounts list --project "$PROJECT_ID" --format='table(email,disabled)' || true
  echo "-- audit logging"
  gcloud projects get-iam-policy "$PROJECT_ID" --format='yaml(auditConfigs)' || true
  echo "-- project access (people and service accounts)"
  gcloud projects get-iam-policy "$PROJECT_ID" --format='yaml(bindings)' || true
  echo "-- billing"
  gcloud billing projects describe "$PROJECT_ID" --format='yaml(billingEnabled,billingAccountName)' || echo "  (cannot read billing; the Cloud Billing API may not be enabled yet)"
  echo
  echo "Check finished. Nothing was changed."
  exit 0
fi

# ---------------------------------------------------------------- confirmation for --apply
echo
if [ "$MODE" = "apply" ]; then
  echo "== APPLY: this will create billed resources in project $PROJECT_ID, region $REGION =="
  printf 'Type the project ID (%s) to continue, anything else cancels: ' "$PROJECT_ID"
  read -r ANSWER || die "no interactive terminal; nothing was changed."
  [ "$ANSWER" = "$PROJECT_ID" ] || die "cancelled; nothing was changed."
else
  echo "== PLAN ONLY: nothing below is executed. Add --apply to make the changes. =="
fi

# ---------------------------------------------------------------- step 0: billing must be linked first
echo
echo "== 0. Billing check =="
if [ "$MODE" = "apply" ]; then
  # Cloud Billing API and Resource Manager API are free and do not need billing themselves.
  run gcloud services enable cloudbilling.googleapis.com cloudresourcemanager.googleapis.com --project "$PROJECT_ID"
  BILLING_ENABLED=""
  for attempt in 1 2 3 4 5 6; do
    BILLING_ENABLED="$(gcloud billing projects describe "$PROJECT_ID" --format='value(billingEnabled)' 2>/dev/null </dev/null || true)"
    [ -n "$BILLING_ENABLED" ] && break
    echo "  waiting for the Cloud Billing API to become ready ($attempt/6)"
    sleep 10
  done
  [ "$BILLING_ENABLED" = "True" ] ||
    die "billing is not linked to $PROJECT_ID. Link it in the console (Billing), then run this again. Nothing billable was created."
  echo "  ok: billing is linked (account: $(gcloud billing projects describe "$PROJECT_ID" --format='value(billingAccountName)'))."
else
  echo "  (apply mode enables the free Cloud Billing API, then STOPS unless billing is linked to $PROJECT_ID)"
fi

# ---------------------------------------------------------------- step 1: APIs
echo
echo "== 1. APIs (only what this step needs) =="
run gcloud services enable storage.googleapis.com cloudkms.googleapis.com iam.googleapis.com --project "$PROJECT_ID"

# ---------------------------------------------------------------- step 2: service accounts
echo
echo "== 2. Service accounts (identities only; NO keys are ever created) =="
for pair in \
  "$SA_BACKUP|EHP backup job: creates encrypted backups" \
  "$SA_VERIFY|EHP verify job: reads and test-restores backups" \
  "$SA_SCHEDULER|EHP scheduler: starts the two jobs"; do
  name="${pair%%|*}"
  display="${pair#*|}"
  if sa_exists "$name"; then
    echo "  exists: $(sa_email "$name")"
  else
    run gcloud iam service-accounts create "$name" --display-name "$display" --project "$PROJECT_ID"
  fi
done

# ---------------------------------------------------------------- step 3: key ring and key
echo
echo "== 3. Cloud KMS key ring and key (software protection, no key material is ever exported) =="
if keyring_exists; then
  echo "  exists: key ring $KEYRING"
else
  run gcloud kms keyrings create "$KEYRING" --location "$REGION" --project "$PROJECT_ID"
fi
if key_exists; then
  echo "  exists: key $KEY (its rotation and destroy-delay are NOT changed by this script)"
else
  NEXT_ROTATION="$(date -u -d "+${ROTATION_DAYS} days" +%Y-%m-%dT%H:%M:%SZ)"
  run gcloud kms keys create "$KEY" --keyring "$KEYRING" --location "$REGION" --purpose encryption \
    --rotation-period "${ROTATION_DAYS}d" --next-rotation-time "$NEXT_ROTATION" \
    --destroy-scheduled-duration "$DESTROY_DELAY" --project "$PROJECT_ID"
fi

echo "  key access: sa-backup may only wrap (encrypt); sa-verify and the two owners may unwrap (decrypt)"
run_retry gcloud kms keys add-iam-policy-binding "$KEY" --keyring "$KEYRING" --location "$REGION" \
  --member "serviceAccount:$(sa_email "$SA_BACKUP")" --role roles/cloudkms.cryptoKeyEncrypter --project "$PROJECT_ID" --quiet
run_retry gcloud kms keys add-iam-policy-binding "$KEY" --keyring "$KEYRING" --location "$REGION" \
  --member "serviceAccount:$(sa_email "$SA_VERIFY")" --role roles/cloudkms.cryptoKeyDecrypter --project "$PROJECT_ID" --quiet
for owner in "${OWNER_LIST[@]}"; do
  run gcloud kms keys add-iam-policy-binding "$KEY" --keyring "$KEYRING" --location "$REGION" \
    --member "user:$owner" --role roles/cloudkms.cryptoKeyDecrypter --project "$PROJECT_ID" --quiet
done

# ---------------------------------------------------------------- step 4: bucket
echo
echo "== 4. Bucket gs://$BUCKET (private, Singapore) =="
LIFECYCLE_FILE="$(mktemp)"
cat >"$LIFECYCLE_FILE" <<'JSON'
{
  "rule": [
    { "action": { "type": "Delete" }, "condition": { "age": 14, "matchesPrefix": ["daily/"] } },
    { "action": { "type": "Delete" }, "condition": { "age": 56, "matchesPrefix": ["weekly/"] } },
    { "action": { "type": "Delete" }, "condition": { "age": 365, "matchesPrefix": ["monthly/"] } }
  ]
}
JSON
if bucket_exists; then
  echo "  exists: gs://$BUCKET (settings below are re-applied; a retention LOCK, if you add one later, is never touched)"
  run gcloud storage buckets update "gs://$BUCKET" --uniform-bucket-level-access --public-access-prevention \
    --soft-delete-duration "$SOFT_DELETE" --lifecycle-file "$LIFECYCLE_FILE" --project "$PROJECT_ID"
else
  run gcloud storage buckets create "gs://$BUCKET" --project "$PROJECT_ID" --location "$REGION" \
    --default-storage-class STANDARD --uniform-bucket-level-access --public-access-prevention \
    --soft-delete-duration "$SOFT_DELETE" --retention-period "$RETENTION_ISO" --lifecycle-file "$LIFECYCLE_FILE"
fi
echo "  (retention policy $RETENTION_ISO is left UNLOCKED on purpose; locking is permanent and is decided after the first restore drill)"

echo "  bucket access: sa-backup create-only; sa-verify read, plus create only under verification/"
run_retry gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member "serviceAccount:$(sa_email "$SA_BACKUP")" --role roles/storage.objectCreator --condition=None --project "$PROJECT_ID"
run_retry gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member "serviceAccount:$(sa_email "$SA_VERIFY")" --role roles/storage.objectViewer --condition=None --project "$PROJECT_ID"
run_retry gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --member "serviceAccount:$(sa_email "$SA_VERIFY")" --role roles/storage.objectCreator \
  --condition="expression=resource.name.startsWith(\"projects/_/buckets/${BUCKET}/objects/verification/\"),title=verification-results-only" \
  --project "$PROJECT_ID"

# ---------------------------------------------------------------- step 5: audit logs
echo
echo "== 5. Data-access audit logs for Cloud Storage and Cloud KMS (every download and unwrap is recorded) =="
if [ "$MODE" = "apply" ]; then
  AUDIT_FILE="$(mktemp)"
  gcloud projects get-iam-policy "$PROJECT_ID" --format=json >"$AUDIT_FILE"
  python3 - "$AUDIT_FILE" <<'PY'
import json, sys

path = sys.argv[1]
policy = json.load(open(path))
wanted = ["storage.googleapis.com", "cloudkms.googleapis.com"]
types = ["ADMIN_READ", "DATA_READ", "DATA_WRITE"]
configs = policy.setdefault("auditConfigs", [])
for service in wanted:
    entry = next((c for c in configs if c.get("service") == service), None)
    if entry is None:
        entry = {"service": service, "auditLogConfigs": []}
        configs.append(entry)
    present = {c.get("logType") for c in entry.setdefault("auditLogConfigs", [])}
    for t in types:
        if t not in present:
            entry["auditLogConfigs"].append({"logType": t})
json.dump(policy, open(path, "w"), indent=2)
PY
  echo "  + gcloud projects set-iam-policy $PROJECT_ID <policy with auditConfigs added; bindings unchanged>"
  gcloud projects set-iam-policy "$PROJECT_ID" "$AUDIT_FILE" --format='value(etag)' >/dev/null
  rm -f "$AUDIT_FILE"
else
  echo "  [would add] auditConfigs for storage.googleapis.com and cloudkms.googleapis.com: ADMIN_READ, DATA_READ, DATA_WRITE (existing bindings unchanged)"
fi

# ---------------------------------------------------------------- done
echo
if [ "$MODE" = "apply" ]; then
  echo "== Done. Now run:  bash infrastructure/backup/setup-foundations.sh --project $PROJECT_ID --check =="
  echo "   and send the owner-review report back (it contains no secrets)."
else
  echo "== Plan finished. Nothing was changed. =="
fi
