#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -euo pipefail
umask 022
UUID="adaptive-panel@mykesarria"
LEGACY_UUID="adaptive-panel-transparency@local"
VERSION="3.6.1"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${SCRIPT_DIR}/${UUID}"
DATA_ROOT="${XDG_DATA_HOME:-${HOME}/.local/share}"
CONFIG_ROOT="${XDG_CONFIG_HOME:-${HOME}/.config}"
STATE_ROOT="${XDG_STATE_HOME:-${HOME}/.local/state}"
EXT_DIR="${DATA_ROOT}/cinnamon/extensions"
TARGET_DIR="${EXT_DIR}/${UUID}"
LEGACY_TARGET_DIR="${EXT_DIR}/${LEGACY_UUID}"
CFG_ROOT="${CONFIG_ROOT}/cinnamon/spices"
TARGET_CFG_DIR="${CFG_ROOT}/${UUID}"
TARGET_CFG_FILE="${TARGET_CFG_DIR}/${UUID}.json"
LEGACY_CFG_DIR="${CFG_ROOT}/${LEGACY_UUID}"
LEGACY_CFG_FILE="${LEGACY_CFG_DIR}/${LEGACY_UUID}.json"
BACKUP_ROOT="${STATE_ROOT}/adaptive-panel/backups"
LOCALE_ROOT="${DATA_ROOT}/locale"
I18N_DOMAIN="${UUID}"
I18N_LANGS=()
LOCALES_TOUCHED=0
STAGE=""
CFG_STAGE=""
BACKUP=""
TARGET_MOVED=0
LEGACY_MOVED=0
NEW_CFG_DIR_CREATED=0
NEW_CFG_FILE_CREATED=0
MIGRATED_SETTINGS=0
MIGRATED_ENABLEMENT=0

cleanup() {
    local result=$?
    trap - EXIT
    if [[ -n "${STAGE}" && -d "${STAGE}" ]]; then rm -rf -- "${STAGE}"; fi
    if [[ -n "${CFG_STAGE}" ]]; then rm -f -- "${CFG_STAGE}"; fi
    if [[ "${result}" -ne 0 ]]; then
        if [[ "${NEW_CFG_FILE_CREATED}" == 1 && -f "${TARGET_CFG_FILE}" ]]; then
            rm -f -- "${TARGET_CFG_FILE}" || true
        fi
        if [[ "${NEW_CFG_DIR_CREATED}" == 1 && -d "${TARGET_CFG_DIR}" ]]; then
            rmdir --ignore-fail-on-non-empty "${TARGET_CFG_DIR}" 2>/dev/null || true
        fi
        if [[ "${TARGET_MOVED}" == 1 && ! -e "${TARGET_DIR}" && -n "${BACKUP}" && -e "${BACKUP}/${UUID}" ]]; then
            mv -- "${BACKUP}/${UUID}" "${TARGET_DIR}" || true
        fi
        if [[ "${LEGACY_MOVED}" == 1 && ! -e "${LEGACY_TARGET_DIR}" && -n "${BACKUP}" && -e "${BACKUP}/${LEGACY_UUID}" ]]; then
            mv -- "${BACKUP}/${LEGACY_UUID}" "${LEGACY_TARGET_DIR}" || true
        fi
        if [[ "${LOCALES_TOUCHED}" == 1 ]]; then
            for lang in "${I18N_LANGS[@]}"; do
                target_mo="${LOCALE_ROOT}/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo"
                backup_mo="${BACKUP}/locale/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo"
                if [[ -n "${BACKUP}" && -f "${backup_mo}" ]]; then
                    mkdir -p -- "$(dirname -- "${target_mo}")" || true
                    cp -p -- "${backup_mo}" "${target_mo}" || true
                elif [[ -z "${BACKUP}" || -f "${BACKUP}/locale-missing-${lang}" ]]; then
                    rm -f -- "${target_mo}" || true
                fi
            done
        fi
        echo "A instalacao falhou; os arquivos anteriores foram restaurados quando possivel." >&2
    fi
    exit "${result}"
}
trap cleanup EXIT

if [[ "${EUID}" == 0 ]]; then
    echo "Execute como usuario da sessao Cinnamon, SEM sudo." >&2
    exit 1
fi
if [[ "${HOME}" != /* || ! -d "${HOME}" ]]; then
    echo "HOME invalido." >&2
    exit 1
fi

for file in extension.js i18n.js metadata.json settings-schema.json settingsPage.py xappSettingsCompat.py LICENSE windowPolicy.js windowRounder.js panelProfiles.js cinnamonAdapter.js diagnosticsWriter.js windowTracker.js updateScheduler.js geometryEngine.js panelOwnership.js strutWorkareaManager.js styleEngine.js panelHeightManager.js panelStateManager.js panelGeometryManager.js panelSyncCoordinator.js nativeInteractionCoordinator.js signalRegistry.js panelRuntimeObserver.js panelContextMenuIntegration.js nativeAutohideBridge.js; do
    if [[ ! -f "${SOURCE_DIR}/${file}" ]]; then
        echo "Arquivo ausente: ${SOURCE_DIR}/${file}" >&2
        exit 1
    fi
done
if [[ ! -f "${SOURCE_DIR}/po/LINGUAS" ]]; then
    echo "Arquivo ausente: ${SOURCE_DIR}/po/LINGUAS" >&2
    exit 1
fi
while IFS= read -r raw_lang || [[ -n "${raw_lang}" ]]; do
    lang="${raw_lang%%#*}"
    lang="${lang//[[:space:]]/}"
    [[ -z "${lang}" ]] && continue
    if [[ ! "${lang}" =~ ^[A-Za-z0-9_@.-]+$ ]]; then
        echo "Locale invalido em po/LINGUAS: ${lang}" >&2
        exit 1
    fi
    I18N_LANGS+=("${lang}")
done < "${SOURCE_DIR}/po/LINGUAS"
if [[ ${#I18N_LANGS[@]} -eq 0 ]]; then
    echo "po/LINGUAS nao declara idiomas mantidos." >&2
    exit 1
fi
for lang in "${I18N_LANGS[@]}"; do
    catalog="${SCRIPT_DIR}/locale/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo"
    if [[ ! -f "${catalog}" ]]; then
        echo "Catalogo de traducao ausente: ${catalog}" >&2
        exit 1
    fi
done

if command -v python3 >/dev/null 2>&1; then
    # -I: never import modules from the folder the installer is run from.
    python3 -I - "${SOURCE_DIR}" "${VERSION}" "${UUID}" <<'PY'
import json, sys
from pathlib import Path
p=Path(sys.argv[1])
m=json.loads((p/'metadata.json').read_text())
assert m['uuid']==sys.argv[3], 'UUID incorreto'
assert m['version']==sys.argv[2], 'Versao incorreta'
json.loads((p/'settings-schema.json').read_text())
for name in ('settingsPage.py', 'xappSettingsCompat.py'):
    source=(p/name).read_text(encoding='utf-8')
    compile(source, str(p/name), 'exec')
PY
fi

mkdir -p -- "${EXT_DIR}" "${BACKUP_ROOT}"
STAGE="$(mktemp -d "${EXT_DIR}/.adaptive-panel-stage.XXXXXX")"
cp -a -- "${SOURCE_DIR}/." "${STAGE}/"
cp -- "${SCRIPT_DIR}/diagnose.sh" "${STAGE}/diagnose.sh"
chmod -R u+rwX,go+rX "${STAGE}"
chmod 755 "${STAGE}" "${STAGE}/diagnose.sh"

# Create one transaction backup whenever either UUID already exists or legacy
# settings are available. Configuration is copied, never moved, so rollback and
# manual downgrade remain possible.
NEEDS_BACKUP=0
if [[ -e "${TARGET_DIR}" || -L "${TARGET_DIR}" || -e "${LEGACY_TARGET_DIR}" || -L "${LEGACY_TARGET_DIR}" || -d "${TARGET_CFG_DIR}" || -d "${LEGACY_CFG_DIR}" ]]; then
    NEEDS_BACKUP=1
fi
for lang in "${I18N_LANGS[@]}"; do
    [[ -f "${LOCALE_ROOT}/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo" ]] && NEEDS_BACKUP=1
done
if [[ "${NEEDS_BACKUP}" == 1 ]]; then
    BACKUP="$(mktemp -d "${BACKUP_ROOT}/$(date +%Y%m%d-%H%M%S)-XXXXXX")"
    if [[ -d "${TARGET_CFG_DIR}" ]]; then cp -a -- "${TARGET_CFG_DIR}" "${BACKUP}/settings-${UUID}"; fi
    if [[ -d "${LEGACY_CFG_DIR}" ]]; then cp -a -- "${LEGACY_CFG_DIR}" "${BACKUP}/settings-${LEGACY_UUID}"; fi
    for lang in "${I18N_LANGS[@]}"; do
        current_mo="${LOCALE_ROOT}/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo"
        if [[ -f "${current_mo}" ]]; then
            mkdir -p -- "${BACKUP}/locale/${lang}/LC_MESSAGES"
            cp -p -- "${current_mo}" "${BACKUP}/locale/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo"
        else
            : > "${BACKUP}/locale-missing-${lang}"
        fi
    done
fi

# Migrate the legacy development settings only when the public UUID does not
# already own a configuration file. Existing public settings always win.
if [[ ! -e "${TARGET_CFG_FILE}" && -f "${LEGACY_CFG_FILE}" ]]; then
    if [[ ! -d "${TARGET_CFG_DIR}" ]]; then
        mkdir -p -- "${TARGET_CFG_DIR}"
        NEW_CFG_DIR_CREATED=1
    fi
    CFG_STAGE="$(mktemp "${TARGET_CFG_DIR}/.adaptive-panel-settings.XXXXXX")"
    cp -p -- "${LEGACY_CFG_FILE}" "${CFG_STAGE}"
    if ! cmp -s -- "${LEGACY_CFG_FILE}" "${CFG_STAGE}"; then
        echo "Falha ao verificar a migracao das preferencias legadas." >&2
        exit 1
    fi
    # A hard link publishes the complete file without overwriting a concurrent public config.
    if ln -T -- "${CFG_STAGE}" "${TARGET_CFG_FILE}"; then
        NEW_CFG_FILE_CREATED=1
        MIGRATED_SETTINGS=1
    elif [[ ! -e "${TARGET_CFG_FILE}" ]]; then
        exit 1
    fi
    rm -f -- "${CFG_STAGE}"
    CFG_STAGE=""
fi

# Archive current/public and legacy extension trees before publishing the new
# tree. The legacy settings directory remains untouched for manual rollback.
if [[ -e "${TARGET_DIR}" || -L "${TARGET_DIR}" ]]; then
    [[ -n "${BACKUP}" ]] || BACKUP="$(mktemp -d "${BACKUP_ROOT}/$(date +%Y%m%d-%H%M%S)-XXXXXX")"
    mv -- "${TARGET_DIR}" "${BACKUP}/${UUID}"
    TARGET_MOVED=1
fi
if [[ -e "${LEGACY_TARGET_DIR}" || -L "${LEGACY_TARGET_DIR}" ]]; then
    [[ -n "${BACKUP}" ]] || BACKUP="$(mktemp -d "${BACKUP_ROOT}/$(date +%Y%m%d-%H%M%S)-XXXXXX")"
    mv -- "${LEGACY_TARGET_DIR}" "${BACKUP}/${LEGACY_UUID}"
    LEGACY_MOVED=1
fi

# Install precompiled gettext catalogs atomically. They are generated at build
# time from po/*.po, so end users do not need msgfmt or other gettext tooling.
LOCALES_TOUCHED=1
for lang in "${I18N_LANGS[@]}"; do
    source_mo="${SCRIPT_DIR}/locale/${lang}/LC_MESSAGES/${I18N_DOMAIN}.mo"
    target_dir="${LOCALE_ROOT}/${lang}/LC_MESSAGES"
    target_mo="${target_dir}/${I18N_DOMAIN}.mo"
    mkdir -p -- "${target_dir}"
    temp_mo="$(mktemp "${target_dir}/.${I18N_DOMAIN}.XXXXXX")"
    cp -p -- "${source_mo}" "${temp_mo}"
    chmod 644 "${temp_mo}"
    mv -f -- "${temp_mo}" "${target_mo}"
done

mv -- "${STAGE}" "${TARGET_DIR}"
STAGE=""
TARGET_MOVED=0
LEGACY_MOVED=0
NEW_CFG_DIR_CREATED=0
NEW_CFG_FILE_CREATED=0
LOCALES_TOUCHED=0

# Best-effort session migration: if the legacy UUID is currently enabled,
# replace it with the public UUID while preserving Cinnamon's optional '!'
# version-check override. Failure here never invalidates the installed files.
if command -v gsettings >/dev/null 2>&1 && command -v python3 >/dev/null 2>&1; then
    if CURRENT_ENABLED="$(gsettings get org.cinnamon enabled-extensions 2>/dev/null)"; then
        if NEW_ENABLED="$(python3 -I - "${CURRENT_ENABLED}" "${LEGACY_UUID}" "${UUID}" <<'PY'
import ast, sys
raw, old, new = sys.argv[1:]
try:
    values = ast.literal_eval(raw)
except Exception:
    raise SystemExit(2)
if not isinstance(values, list):
    raise SystemExit(2)
public = next((item for item in values if isinstance(item, str)
               and (item[1:] if item.startswith('!') else item) == new), None)
if public is None:
    public = ('!' if '!' + old in values else '') + new
out=[]
changed=False
for item in values:
    if not isinstance(item, str):
        continue
    prefix='!' if item.startswith('!') else ''
    core=item[1:] if prefix else item
    candidate=public if core in (old, new) else item
    if core==old:
        changed=True
    if candidate not in out:
        out.append(candidate)
if not changed:
    raise SystemExit(3)
print(repr(out))
PY
)"; then
            if gsettings set org.cinnamon enabled-extensions "${NEW_ENABLED}" >/dev/null 2>&1; then
                MIGRATED_ENABLEMENT=1
            fi
        fi
    fi
fi

printf '\nAdaptive Panel %s instalado em:\n  %s\n' "${VERSION}" "${TARGET_DIR}"
printf 'UUID publico:\n  %s\n' "${UUID}"
if [[ -n "${BACKUP}" ]]; then printf 'Backup da instalacao anterior:\n  %s\n' "${BACKUP}"; fi
if [[ "${MIGRATED_SETTINGS}" == 1 ]]; then
    printf 'Preferencias migradas de %s para %s com verificacao byte a byte.\n' "${LEGACY_UUID}" "${UUID}"
else
    printf 'Preferencias do UUID publico preservadas; nenhuma configuracao existente foi sobrescrita.\n'
fi
if [[ "${MIGRATED_ENABLEMENT}" == 1 ]]; then
    printf 'Estado habilitado do Cinnamon migrado para o novo UUID.\n'
fi

cat <<'MSG'

A versao 3.6.1 corrige a heranca do visual de paineis removidos, avisa quando as
configuracoes nao podem ser lidas e deixa cada atualizacao do painel mais leve.

A serie 3.6 traz suporte ao Linux Mint 27 / Cinnamon 6.8, validado em Wayland numa
maquina real, e torna estavel o modo "Ajustar ao conteudo" para paineis estilo dock: um
dock vazio continua visivel e, no modo de edicao, oferece espaco para soltar applets.

A migracao do UUID legado adaptive-panel-transparency@local continua preservada.
Base TypeScript mantida; o pacote instalado continua sendo JavaScript para Cinnamon/CJS.
MSG
if [[ "${MIGRATED_ENABLEMENT}" != 1 ]]; then
    cat <<'MSG'

Abra Configuracoes do Sistema > Extensoes e habilite "Adaptive Panel" no novo UUID.
Se a instancia legada ainda aparecer carregada na sessao atual, saia da sessao e entre
de novo antes de habilitar a nova, para evitar duas instancias simultaneas. No Wayland,
reiniciar o Cinnamon encerra a sessao.
MSG
fi
printf '\nDiagnostico instalado:\n  bash "%s/diagnose.sh"\n' "${TARGET_DIR}"
