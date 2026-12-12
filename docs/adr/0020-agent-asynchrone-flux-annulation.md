# ADR 0020 — Tour d'agent asynchrone, flux de réponse et annulation

- **Statut** : accepté
- **Date** : 2026-12-12
- **Contexte** : issues #3, #4, #8 ; complète l'ADR 0011 (IPC de flux et annulation)

## Problème

Un tour d'agent dure de quelques secondes à plusieurs minutes. Avant cette
décision, il bloquait trois choses à la fois : le thread principal de Tauri
(commandes synchrones), la boucle RPC séquentielle du sidecar, et l'utilisateur,
qui ne voyait rien avant la fin et ne pouvait pas l'interrompre.

## Décision

### Aucune attente sur le thread de la fenêtre

Les commandes Tauri sont `async` ; l'attente du sidecar et l'accès au trousseau
passent par `spawn_blocking`. Le verrou du `SidecarManager` ne protège que la
copie du handle.

### Les appels IA quittent la boucle RPC, SQLite reste au thread principal

`agent.turn`, `provider.chat`, `provider.test` et `provider.models` s'exécutent
sur un pool de workers. La connexion SQLite n'est pas partageable entre threads
et ses repositories l'utilisent directement : plutôt que de verrouiller tout le
stockage, `get_store()` renvoie hors du thread principal un proxy
(`OwnerThreadProxy`) dont chaque appel est exécuté par la boucle RPC entre deux
requêtes. Un seul tour d'agent par projet à la fois (`agent_busy`).

Conséquence acceptée : un appel au store depuis un worker attend la fin d'une
requête synchrone longue du thread principal (export PDF, `project.simulate`).

### Le texte est diffusé en aperçu, le résultat reste la référence

Le sidecar émet la notification `agent.delta` (`text`, `iteration`,
`tool_start`, `tool_end`) avec le `turnId` fourni par l'interface. Les fragments
sont regroupés (48 caractères ou 60 ms) pour limiter le trafic. Rust les publie
sur le canal `agent:event`, distinct des simulations. L'interface les affiche
tels quels, sans interpolation ; à la fin du tour, la conversation enregistrée
remplace l'aperçu. Seul l'écran d'entretien s'abonne, pour ne pas réafficher
toute l'application à chaque fragment.

### L'annulation interrompt l'attente réseau

`agent.cancel { projectId, turnId? }` est traité par la boucle RPC : il annule
la tâche asyncio du tour, ce qui ferme le flux HTTP du fournisseur. Le tour
répond par une erreur `AGENT_ERROR` de code `cancelled`, que l'interface ne
présente pas comme une panne. Le message utilisateur, déjà enregistré avant
l'appel, reste dans l'historique ; son renvoi à l'identique n'est pas dupliqué.

Limite : les outils s'exécutent de façon synchrone dans la boucle d'agent ; une
annulation demandée pendant un outil (par exemple une simulation) prend effet à
la fin de celui-ci.

## Protocole

`1.17.0` : méthode `agent.cancel`, notification `agent.delta`, champ optionnel
`turnId` dans `AgentTurnParams`.
