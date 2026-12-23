#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -u

UUID="adaptive-panel@mykesarria"
DIR="${XDG_DATA_HOME:-${HOME}/.local/share}/cinnamon/extensions/${UUID}"
CFG="${XDG_CONFIG_HOME:-${HOME}/.config}/cinnamon/spices/${UUID}/${UUID}.json"
RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
STATE="${RUNTIME_DIR}/${UUID}-state.json"

section() {
    printf '\n=== %s ===\n' "$1"
}

echo "=== Cinnamon ==="
cinnamon --version 2>/dev/null || true

section "Sessao"
echo "XDG_SESSION_TYPE=${XDG_SESSION_TYPE:-}"
echo "XDG_CURRENT_DESKTOP=${XDG_CURRENT_DESKTOP:-}"
echo "DISPLAY=${DISPLAY:-}"

section "Metadata"
if [[ -f "${DIR}/metadata.json" ]]; then
    cat "${DIR}/metadata.json"
else
    echo "metadata.json nao encontrado em ${DIR}"
fi

section "Configuracao efetiva"
if [[ -f "${CFG}" ]]; then
    # -I: never import modules from the folder the script is run from.
    python3 -I - "${CFG}" <<'PYCFG' 2>/dev/null || true
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    d = json.load(f)
def value(key, default=None):
    item=d.get(key, default)
    if isinstance(item, dict) and "value" in item:
        return item["value"]
    if isinstance(item, dict) and "default" in item:
        return item["default"]
    return item
print(f"painel selecionado no editor: {value('selected-panel-id','')}")
raw=value("panel-profiles-json","")
try:
    doc=json.loads(raw) if isinstance(raw,str) and raw.strip() else {"profiles":{}}
except Exception as exc:
    print(f"perfis: JSON invalido: {exc}")
    doc={"profiles":{}}
profiles=doc.get("profiles",{}) if isinstance(doc,dict) else {}
print(f"perfis salvos: {len(profiles)}")
for pid in sorted(profiles, key=lambda x:(0,int(x)) if str(x).isdigit() else (1,str(x))):
    p=profiles[pid] if isinstance(profiles[pid],dict) else {}
    v=p.get("values",{}) if isinstance(p.get("values"),dict) else {}
    print(f"  painel {pid}: habilitado={bool(p.get('enabled'))} monitor={p.get('lastMonitor')} posicao={p.get('lastPosition')}")
    print(f"    opacidade={v.get('normalOpacity')}% adaptativa={v.get('adaptiveEnabled')} janela={v.get('windowOpacity')}%")
    print(f"    altura={v.get('customHeightEnabled')} valor={v.get('panelHeight')}px")
    print(f"    comprimento={v.get('customWidthEnabled')} modo={v.get('widthMode')} percentual={v.get('widthPercent')} fixo={v.get('widthPixels')}")
    print(f"    flutuante={v.get('edgeOffsetEnabled')} margem={v.get('edgeMargin')} cantos={v.get('roundedCornersEnabled')} raio={v.get('cornerRadius')} sombra={v.get('styleShadowEnabled')}")
    print(f"    encostar={v.get('adaptiveAttachEnabled')} barra-completa={v.get('adaptiveFullPanelEnabled')} sobreposicao={v.get('overlapControlEnabled')}")
print("atalhos globais do menu do painel:")
print(f"  process-manager-shortcut-enabled: {value('process-manager-shortcut-enabled', True)}")
print("configuracao global de janelas:")
for k in ["window-corners-enabled","window-corner-radius","window-corners-skip-maximized","window-corners-skip-tiled","window-corners-exclude"]:
    print(f"  {k}: {value(k)}")
PYCFG
else
    echo "arquivo de configuracao ainda nao criado"
fi
if process_manager="$(command -v superlight || command -v gnome-system-monitor)"; then
    echo "  gerenciador de processos: disponivel (${process_manager})"
else
    echo "  gerenciador de processos: superlight e gnome-system-monitor nao encontrados; atalho oculto"
fi

section "Politica nativa do painel"
printf 'panels-enabled:  '
gsettings get org.cinnamon panels-enabled 2>/dev/null || true
printf 'panels-autohide: '
gsettings get org.cinnamon panels-autohide 2>/dev/null || true
printf 'panels-height:   '
gsettings get org.cinnamon panels-height 2>/dev/null || true

if [[ "${XDG_SESSION_TYPE:-}" == "x11" ]]; then
    section "Monitores X11"
    if command -v xrandr >/dev/null 2>&1; then
        xrandr --current 2>/dev/null | awk '/ connected/{print}' || true
    else
        echo "xrandr nao encontrado"
    fi

    section "Area de trabalho reportada pelo X11"
    if command -v xprop >/dev/null 2>&1; then
        xprop -root _NET_WORKAREA _NET_CURRENT_DESKTOP 2>/dev/null || true
        echo "NET_WORKAREA usa coordenadas globais por workspace; nao e uma medida isolada de cada monitor."
    fi
else
    section "Monitores / compositor Wayland"
    echo "Sessao Wayland detectada. xrandr/xprop nao sao usados como fonte de verdade pelo diagnostico."
    echo "Geometria efetiva dos paineis e monitores e reportada pelo estado runtime do Cinnamon abaixo."
fi

section "Estado em tempo real do Adaptive Panel"
if ! /usr/bin/python3 -I - "${STATE}" "${DIR}/metadata.json" <<'PYSTATE' 2>/dev/null
import json, sys
try:
    from gi.repository import Gio
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    result = bus.call_sync("org.Cinnamon", "/org/Cinnamon/AdaptivePanel", "org.Cinnamon.AdaptivePanel",
                           "GetDiagnostics", None, None, Gio.DBusCallFlags.NO_AUTO_START, 2000, None)
    d = json.loads(result.unpack()[0])
    if d.get("diagnosticsMode") != "detailed":
        raise ValueError("diagnostico detalhado indisponivel")
except Exception:
    with open(sys.argv[1], encoding="utf-8") as f:
        d = json.load(f)
    if d.get("diagnosticsMode") == "live":
        print("Diagnostico detalhado indisponivel no Cinnamon. Exibindo o resumo salvo.")
metadata_version = None
try:
    with open(sys.argv[2], encoding="utf-8") as f:
        metadata_version = json.load(f).get("version")
except Exception:
    pass
runtime_version = d.get("version")
print(f"versao em runtime: {runtime_version}")
if metadata_version is not None:
    print(f"versao instalada: {metadata_version}")
    if str(runtime_version) != str(metadata_version):
        print("  ATENCAO: runtime e metadata diferem; desative e ative a extensao; se persistir, saia da sessao e entre de novo (no Wayland, reiniciar o Cinnamon encerra a sessao).")
update=d.get("updateMode",{}) if isinstance(d.get("updateMode"),dict) else {}
print("atualizacao interna:")
print(f"  modo: {update.get('mode','desconhecido')}")
print(f"  polling periodico: {update.get('periodicPolling','desconhecido')}")
print(f"  ownership: autoridade={update.get('panelAuthority','desconhecido')} razoes={update.get('nativeOwnershipReasons',[])}")
print(f"  contrato: {update.get('ownershipContract','desconhecido')}")
print(f"  sinais conectados: {update.get('signalConnections','?')}")
print(f"  janelas observadas: {update.get('watchedWindows','?')}")
print(f"  atores de painel observados: {update.get('watchedPanelActors','?')}")
print(f"  atores de conteudo observados: {update.get('watchedPanelContentActors','?')}")
print(f"  grupos de sinais: {update.get('signalGroups','?')}")
print(f"  dirty global pendente: {update.get('pendingGlobalDirtyMask',0)} paineis-dirty={update.get('pendingPanelDirtyCount',0)}")
print(f"  reconciliacoes de autohide pendentes: {update.get('pendingAutohideReconciles',0)}")
print(f"  ponte autohide flutuante: paineis={update.get('nativeAutohideBridgedPanels',0)}")
print(f"  recaptura de tema pendente: {update.get('themeRecapturePending',False)}")
print(f"  pendencias: idle={update.get('pendingIdleUpdate',False)} settle={update.get('pendingProfileSettle',False)} rebuild={update.get('pendingRebuild',False)} rebuild-adiado={update.get('deferredNativeRebuildReason',None)} workspace-settle={update.get('pendingWorkspaceSettle',False)} shell-settle={update.get('pendingShellSettle',False)} topologia-painel={update.get('pendingPanelTopologyUpdate',False)}")
print(f"  troca de workspace: ativa={update.get('workspaceSwitching',False)} atualizacao-pendente={update.get('pendingWorkspaceUpdate',False)} completion-latch={update.get('workspaceCompletionLatched',False)}")
print(f"  overview/expo: ativo={update.get('shellTransitionActive',False)} fontes={update.get('shellTransitionSources',[])} atualizacao-pendente={update.get('pendingShellUpdate',False)}")
print(f"  mostrar area de trabalho: ativo={update.get('showingDesktopActive',False)}")
print(f"  edicao do painel: ativa={update.get('panelEditModeActive',False)} geometria={update.get('panelEditGeometryMode','adaptive')} escrevendo-altura={update.get('writingPanelHeight',False)}")
for item in d.get('panelEditDnd',[]) or []:
    print(f"  DND painel {item.get('panelId')}: global-edit={item.get('globalEditMode',False)} native-edit={item.get('nativePanelEditMode',False)} menu-contexto={item.get('contextMenuOpen',False)}")
    zones=item.get('zones',{}) if isinstance(item.get('zones'),dict) else {}
    for name,label in [('start','inicio'),('center','centro'),('end','fim')]:
        zone=zones.get(name,{}) if isinstance(zones.get(name),dict) else {}
        print(f"    zona {label}: presente={zone.get('present',False)} tamanho={zone.get('width',0)}x{zone.get('height',0)} filhos={zone.get('children',0)} delegate={zone.get('delegatePresent',False)}/{zone.get('delegateSupportsDrop',False)} applets={zone.get('applets',0)} drag-ok={zone.get('draggableEnabled',0)} drag-bloqueado={zone.get('draggableInhibited',0)} drag-desconhecido={zone.get('draggableUnknown',0)}")
print(f"  reconciliacoes adaptativas pendentes: {update.get('pendingGeometrySettles',0)}")
baselines=d.get('nativePanelThicknessBaselines',{}) if isinstance(d.get('nativePanelThicknessBaselines'),dict) else {}
perf=d.get('performance',{}) if isinstance(d.get('performance'),dict) else {}
print("performance:")
print(f"  updates solicitados={perf.get('updateRequests',0)} coalescidos={perf.get('coalescedUpdates',0)}")
print(f"  syncs={perf.get('syncPasses',0)} paineis-processados={perf.get('panelSyncs',0)} snapshots-janelas={perf.get('windowSnapshotBuilds',0)} janelas-varridas={perf.get('windowsScanned',0)}")
print(f"  sync medio={float(perf.get('averageSyncMs',0) or 0):.3f} ms ultimo={float(perf.get('lastSyncMs',0) or 0):.3f} ms pior={float(perf.get('worstSyncMs',0) or 0):.3f} ms")
print(f"  geometria: escritas={perf.get('geometryWrites',0)} evitadas={perf.get('geometryWritesAvoided',0)} auto-reparos={perf.get('selfHeals',0)} reparos-imediatos={perf.get('fastGeometryRepairs',0)}")
print(f"  ownership: adiamentos={perf.get('ownershipDeferrals',0)} reconciliacoes={perf.get('ownershipReconciliations',0)} reparos-de-fronteira={perf.get('ownershipBoundaryRepairs',0)}")
print(f"  estilo: escritas={perf.get('styleWrites',0)} evitadas={perf.get('styleWritesAvoided',0)}")
print(f"  struts: criados={perf.get('strutCreates',0)} atualizados={perf.get('strutUpdates',0)} reutilizados={perf.get('strutReuses',0)} workarea-updates={perf.get('workareaUpdates',0)}")
integrity=d.get('integrity',{}) if isinstance(d.get('integrity'),dict) else {}
print(f"integridade dos paineis: {'OK' if integrity.get('ok',True) else 'ATENCAO'}")
for item in integrity.get('warnings',[]) or []:
    print(f"  painel {item.get('panelId')}: {', '.join(item.get('warnings',[]) or [])}")
print(f"referencias nativas de espessura preservadas: {len(baselines)}")
for pid in sorted(baselines, key=lambda x:(0,int(x)) if str(x).isdigit() else (1,str(x))):
    print(f"  painel {pid}: {baselines[pid]}")
profiles=d.get("panelProfiles",{})
print(f"perfis em runtime: {len(profiles)}")
for pid in sorted(profiles, key=lambda x:(0,int(x)) if str(x).isdigit() else (1,str(x))):
    p=profiles[pid]
    print(f"  painel {pid}: habilitado={p.get('enabled')} monitor={p.get('lastMonitor')} posicao={p.get('lastPosition')}")
    print(f"    opacidade={p.get('normalOpacity')}%/{p.get('windowOpacity')}% comprimento={p.get('customWidthEnabled')} flutuante={p.get('edgeOffsetEnabled')} cantos={p.get('roundedCornersEnabled')}")
    print(f"    encostar={p.get('adaptiveAttachEnabled')} barra-completa={p.get('adaptiveFullPanelEnabled')}")
managed=[p for p in d.get("panels",[]) if isinstance(p,dict)]
print(f"paineis efetivamente gerenciados: {len(managed)}")
settings=d.get("settings",{})
print("configuracao global de janelas:")
for k in sorted(settings): print(f"  {k}: {settings[k]}")
panels=d.get("panels",[])
if not panels: print("paineis gerenciados: nenhum (perfis desativados ou estado ainda nao publicado)")
for p in panels:
    g=p.get("geometry",{})
    print(f"painel {p.get('panelId')}: monitor={p.get('monitor')} posicao={p.get('position')}")
    print(f"  geometria: x={g.get('x')} y={g.get('y')} largura={g.get('width')} altura={g.get('height')}")
    print(f"  autohide nativo: {p.get('nativeAutohide')}")
    print(f"  reserva: modo={p.get('reservationMode')} helper={p.get('helperReservationPixels')}px")
    print(f"  opacidade: {p.get('opacity')}% janela-tocando={p.get('touchingWindow')} fullscreen={p.get('fullscreenWindow')}")
    print(f"  geometria customizada: comprimento={p.get('customLength', p.get('customWidth'))} afastamento={p.get('edgeOffset')}")
    print(f"  recolher: habilitado={p.get('adaptiveAttach')} ativo={p.get('attachedToEdge')} maximizada={p.get('maximizedWindow')}")
    print(f"  modo adaptativo: {p.get('adaptivePanelMode')} barra-completa={p.get('fullPanelMode')}")
    print(f"  margem salva={p.get('requestedEdgeMargin')}px efetiva={p.get('effectiveEdgeMargin')}px")
    if p.get('integrityOk') is False:
        print(f"  integridade: ATENCAO {p.get('integrityWarnings',[])}")
    else:
        print("  integridade: OK")
print("arredondamento global de janelas:")
corners=d.get("windowCorners",{})
for k,v in corners.items():
    if k!="windows": print(f"  {k}: {v}")
for w in corners.get("windows",[]):
    print(f"  janela: classe={w.get('wmClass')} monitor={w.get('monitor')} motivo={w.get('reason')}")
    effect=w.get("effect")
    if effect:
        print(f"    pintura={effect.get('status')} coordenadas={effect.get('coordinateMethod')}")
        print(f"    frame-local={effect.get('frameRect')} textura={effect.get('textureSize')} paint-local={effect.get('paintRect')}")
        if effect.get("error"): print(f"    erro={effect['error']}")
if corners.get("enabled") and corners.get("skipMaximized"):
    print("  Janelas maximizadas estao excluidas. Teste com o Nemo RESTAURADO, nao maximizado.")
print("  mask-submitted confirma envio da mascara, nao valida visualmente a renderizacao.")
PYSTATE
then
    if [[ -f "${STATE}" ]]; then
        cat "${STATE}"
    else
        echo "estado em tempo real nao encontrado: ${STATE}"
        echo "Ative a extensao e execute este diagnostico novamente."
    fi
fi

section "Looking Glass - Adaptive Panel"
TMP_LG="$(mktemp)"
trap 'rm -f "${TMP_LG}"' EXIT
gdbus call --session \
  --timeout 8 \
  --dest org.Cinnamon.LookingGlass \
  --object-path /org/Cinnamon/LookingGlass \
  --method org.Cinnamon.LookingGlass.GetErrorStack >"${TMP_LG}" 2>/dev/null || true
if [[ -s "${TMP_LG}" ]]; then
    sed 's/}, {/}\n{/g' "${TMP_LG}" | grep -i -E 'adaptive-panel@mykesarria|adaptive-panel-transparency|adaptive panel|Gjs-CRITICAL|Cjs-CRITICAL|disposed|ap_paint_rect|ap_frame_rect|GLSL|shader.*error' | tail -n 60 || true
else
    echo "Looking Glass indisponivel ou sem saida."
fi

section "Journal da sessao"
journalctl --user -b --no-pager 2>/dev/null \
    | grep -i -E 'adaptive-panel@mykesarria|adaptive-panel-transparency|adaptive panel|Gjs-CRITICAL|Cjs-CRITICAL|disposed|ap_paint_rect|ap_frame_rect|GLSL|shader.*error' \
    | tail -n 80 || true

section ".xsession-errors relevante"
if [[ -f "${HOME}/.xsession-errors" ]]; then
    grep -i -E 'adaptive-panel@mykesarria|adaptive-panel-transparency|adaptive panel|Gjs-CRITICAL|Cjs-CRITICAL|disposed|ap_paint_rect|ap_frame_rect|GLSL|shader.*error' "${HOME}/.xsession-errors" \
        | tail -n 80 || true
else
    echo "${HOME}/.xsession-errors nao existe nesta sessao."
fi

section "Fim"
