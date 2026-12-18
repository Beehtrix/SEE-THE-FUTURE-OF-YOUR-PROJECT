# ADR 0021 — Fournisseur Cloudflare Workers AI

- **Statut** : accepté
- **Date** : 2026-12-14
- **Contexte** : issue #16

## Constat

Une sonde manuelle, passée par l'adaptateur OpenAI-compatible de
`packages/providers` sur un compte réel, a montré que l'endpoint
`/client/v4/accounts/{account_id}/ai/v1/chat/completions` gère le streaming SSE,
les appels d'outils et le retour d'un résultat d'outil pour
`llama-4-scout-17b-16e-instruct`, `gpt-oss-120b` et `gpt-oss-20b`.
`llama-3.3-70b-instruct-fp8-fast` renvoie des arguments mal typés et des
réponses moins fiables ; `qwen3.8-27b` raisonne longtemps sans texte visible.
Deux modèles testés avaient été retirés entre-temps.

En revanche, `GET /ai/v1/models` n'existe pas (erreur 7001) et les erreurs
Cloudflare suivent le format `{"errors": [{"code", "message"}]}`, avec un token
refusé en HTTP 400.

## Décision

- **Adaptateur dédié** `CloudflareWorkersAIAdapter`, qui hérite de l'adaptateur
  OpenAI-compatible pour le chat et ne remplace que la liste des modèles.
- **Catalogue natif** `/ai/models/search?task=Text Generation` pour la liste et
  le test de connexion : il valide à la fois le token et l'Account ID, et donne
  outils, contexte, prix et date de retrait. Seuls les modèles qui appellent des
  outils et ne sont pas annoncés comme retirés sont proposés ; les modèles
  vérifiés viennent en tête.
- **Account ID dans l'URL de base** du profil. Le catalogue expose un modèle
  d'URL contenant `{account_id}` ; l'interface demande l'identifiant et
  construit l'URL. Aucun changement de protocole. L'Account ID n'est pas un
  secret ; le token reste dans le trousseau.
- **Erreurs** : token refusé → `auth_error` ; modèle retiré → `model_not_found` ;
  quota gratuit quotidien épuisé → nouveau code `quota_exceeded`, non
  réessayable (le quota ne revient qu'à 00:00 UTC).
- **Prix de la matrice** pour les modèles vérifiés, afin que le budget et
  l'usage fonctionnent même sans passer par le catalogue.

## Hors périmètre

AI Gateway n'est pas utilisé : ses journaux et son cache conservent des
requêtes chez Cloudflare, ce qui contredirait la promesse de non-conservation de
Workers AI. Son usage exigerait d'abord une mise à jour de la politique de
confidentialité.

## Conséquences

- La liste des modèles suit le catalogue Cloudflare sans mise à jour de l'app ;
  la liste des modèles vérifiés et les prix de la matrice, eux, sont à revoir
  quand Cloudflare retire un modèle.
- Un modèle non vérifié peut être choisi ; il n'est pas garanti avec l'agent.
