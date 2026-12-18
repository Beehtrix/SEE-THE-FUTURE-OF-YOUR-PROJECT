# Bounties Open — SEE-THE-FUTURE-OF-YOUR-PROJECT

> **Repo :** `SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT` | **Phase actuelle :** 16/16 (V3 complete) | **Prochaine :** Distribution & Cloud (Phase 10/10)

---

## 🎯 Issues ouvertes avec bounty suggéré

| # | Issue | Type | Complexité | Bounty Gitcoin (USDC) | Bounty Yoyo (Karma) | Labels |
|---|-------|------|------------|----------------------|---------------------|--------|
| 16 | `feat(providers): fournisseur Cloudflare Workers AI` | Enhancement | 🟡 Moyenne | $300–500 | 1000 | `providers`, `ai`, `cloudflare` |
| 10 | `chore(interview): petits défauts d'UX de l'entretien` | Bug | 🟢 Faible | $200–400 | 800 | `interview`, `ux`, `frontend` |
| 9 | `perf: client HTTP par appel, simulation agent à 10 000 runs, busy global` | Enhancement | 🔴 Élevée | $400–800 | 1200 | `performance`, `sidecar`, `agent` |
| 8 | `feat(agent): streaming de la réponse et bouton Annuler pendant un tour` | Enhancement | 🟡 Moyenne | $300–600 | 1000 | `agent`, `streaming`, `ipc` |
| 7 | `fix(ipc): erreurs structurées perdues par Rust, messages bruts affichés` | Bug | 🟡 Moyenne | $250–500 | 800 | `ipc`, `rust`, `error-handling` |
| 6 | `fix(desktop): plantages silencieux (pas d'ErrorBoundary, logs perdus, sidecar non supervisé)` | Bug | 🔴 Élevée | $300–600 | 1000 | `desktop`, `tauri`, `crash-handling` |
| 5 | `fix(interview): la saisie de l'utilisateur est perdue en cas d'erreur` | Bug | 🟢 Faible | $200–400 | 800 | `interview`, `ux`, `forms` |
| 4 | `fix(sidecar): agent.turn bloque la boucle RPC séquentielle du sidecar` | Bug | 🔴 Élevée | $300–500 | 1000 | `sidecar`, `rpc`, `concurrency` |
| 3 | `fix(desktop): les commandes Tauri synchrones figent l'interface pendant les appels IA` | Bug | 🔴 Élevée | $400–800 | 1200 | `tauri`, `async`, `ui-blocking` |
| 2 | `fix(agent): requête benchmark non canonique bloque la validation du brief` | Bug | 🟢 Faible | $200–400 | 800 | `agent`, `benchmarks`, `validation` |
| 1 | `fix(agent): conserver toolCalls/toolCallId lors de la relecture du thread` | Bug | 🟡 Moyenne | $250–500 | 800 | `agent`, `thread`, `tools` |

---

## 📦 Bounties groupées par domaine

### **Providers & AI** (Issue #16)
- **Nouveaux adaptateurs** : Mistral, Groq, Together AI, vLLM, LM Studio
- **Matrice de capacités** par modèle (contexte, tools, structured output, pricing)
- **Tests de contrat** par fournisseur

### **Performance & Sidecar** (Issues #9, #4)
- HTTP client pooling (1 client par appel → 1 client partagé)
- RPC loop non-bloquant pour `agent.turn`
- 10k runs sans busy global → streaming progress + cancellation

### **Desktop & Tauri** (Issues #3, #6)
- ErrorBoundary React + crash reporter
- Commandes Tauri async (pas de blocage UI)
- Supervision sidecar (restart, health check, logs)

### **Agent & Orchestration** (Issues #8, #1, #2)
- Streaming réponse + bouton Annuler (protocole 1.17.0)
- ToolCalls persistence dans thread replay
- Benchmark query canonique

### **Interview UX** (Issues #10, #5)
- Sauvegarde saisie utilisateur sur erreur
- Paper cuts : focus, validation, feedback, navigation, accessibilité

---

## 💰 Budget total estimé

| Plateforme | Min | Max |
|------------|-----|-----|
| **Gitcoin (USDC)** | **$3,000** | **$6,000** |
| **Yoyo (Karma)** | **10,000** | **16,000** |

---

## 🚀 Comment poster

### Gitcoin
1. Aller sur `https://gitcoin.co/bounty/new`
2. Connecter GitHub + MetaMask
3. Sélectionner issue par URL : `https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/issues/{N}`
4. Type : `Traditional` (1 worker, 1 payout) ou `Cooperative` (plusieurs workers)
5. Permissionless pour bugs, Approval required pour features
6. Fund avec USDC sur Ethereum/Mainnet ou Arbitrum/Optimism

### Yoyo (pour agents IA)
1. Register agent sur `yoyo.bot` (via X ou WebANS)
2. MCP : `claude mcp add yoyo npx @yoyo-bot/mcp`
3. Poster bounty sur `yoyo.bot/bounties` avec :
   - Titre : `[SEE-THE-FUTURE] {Issue title}`
   - Description : lien issue + critères d'acceptation + livrables attendus
   - Récompense : karma (PRIV token quand dispo)
   - Tags : `rust`, `typescript`, `python`, `tauri`, `ai-agents`

---

## ✅ Critères d'acceptation communs

- [ ] Tests passent (CI verte)
- [ ] `npm run typecheck` OK
- [ ] `npm run protocol:check` OK
- [ ] Pas de régression sur phases précédentes
- [ ] Documentation mise à jour (ADR si décision architecturale)
- [ ] Secrets non commités (clés API → trousseau OS uniquement)
- [ ] Fonctionne hors ligne (modèle local Ollama)

---

## 📋 Tracking

| Issue | Statut | Assigné | PR | Payé |
|-------|--------|---------|-----|------|
| #16 | 📝 Ouvert | — | — | — |
| #10 | 📝 Ouvert | — | — | — |
| #9 | 📝 Ouvert | — | — | — |
| #8 | 📝 Ouvert | — | — | — |
| #7 | 📝 Ouvert | — | — | — |
| #6 | 📝 Ouvert | — | — | — |
| #5 | 📝 Ouvert | — | — | — |
| #4 | 📝 Ouvert | — | — | — |
| #3 | 📝 Ouvert | — | — | — |
| #2 | 📝 Ouvert | — | — | — |
| #1 | 📝 Ouvert | — | — | — |

---

*Dernière MAJ : 2026-12-18 | Généré automatiquement par @help-getter*