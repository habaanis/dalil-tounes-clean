# Recette acquisition e-mail - candidat ferme
## Perimetre
Sans compte ni application destinataire. Une invitation de recette a usage unique, validee cote serveur et liee a la marque, au perimetre ASA et a l'adresse, est obligatoire. Une demande de verification ne vaut pas consentement. La confirmation requiert le secret recu dans la boite e-mail et le choix explicite valide par le recepisse de la page destinataire. Le refus reste independant de l'activation professionnelle. WhatsApp et SMS restent fermes, faute de preuve fiable du numero. Aucune campagne automatique ni ajout de contacts a Brevo.

## Transport candidat
- Brevo propose 300 e-mails/jour dans son offre gratuite : https://help.brevo.com/hc/fr/articles/208580669-FAQ-Quels-sont-les-limites-de-l-offre-Gratuit
- API transactionnelle : https://developers.brevo.com/reference/send-transac-email
- Mode sandbox officiel (X-Sib-Sandbox: drop) : https://developers.brevo.com/docs/using-sandbox-mode
- Supabase Auth ne garantit pas la livraison publique avec son SMTP par defaut : https://supabase.com/docs/guides/auth/auth-smtp
- Le module Brevo de Lienora actuellement present ne fait que synchroniser des prospects dans une liste. Ne pas reutiliser ses fonctions de synchronisation pour le consentement, ni supposer que le compte dispose d'un expediteur verifie.
- Adresse d'expediteur verifiee dans le domaine de chaque marque, cle dediee au serveur par le canal officiel, quota gratuit verifie. Ne jamais copier les secrets dans le chat, les journaux, le navigateur ou Git.
- Le texte est fixe et non promotionnel, sans suivi individuel demande (contactPixelTrackingConsent:false), sans destinataire supplementaire. URL publique sans secret; codes de confirmation et de retrait a saisir dans la page. Ne pas laisser un prestataire de tracking reecrire un lien porteur de secret.
- Aucun retry automatique en cas d'incertitude. HTTP 201 ne prouve ni reception, ni autorisation. Le mode sandbox est incapable de produire une preuve de consentement.

## Conditions restantes avant mise en service
1. Confirmer l'acces au service transactionnel existant, expediteur et quota pour chaque domaine; tester reellement le sandbox, sans envoi.
2. Implémenter et tester les quatre operations SQL privees atomiques (lecture contact exact, challenge, lecture preuve et confirmation), le controle d'invitation a usage unique et les limites de debit partagees. Ne jamais faire confiance a une declaration du navigateur. Les interfaces du module sont des contrats a satisfaire, pas des controles deja deployes.
3. Raccorder le formulaire de demande et la saisie des codes a la page destinataire existante, au composeur et aux routes hebergees. Le module est a ce stade hors bundle Edge actif. Recette SQL/Auth/HTTP ciblee requise; pas de repetition des tests anciens sans changement.
4. Essai reel volontaire du proprietaire sur sa propre adresse apres verification du prestataire, sans contenu commercial; controle de retrait et blocage de la preparation ulterieure. Maintenir le verrou manuel jusque-la.
5. Les fonctions existantes de rappel, resultats et liens restent distinctes. Ne lever aucun verrou de production sans validation des conditions de sortie; aucun abonnement et aucune activation generale.

## Recette
Node 22.16.0 : 76 assertions reussies (38 par marque) sur les deux modules exacts, prestataire, repertoire SQL et preuve d'initiation simules, sans acces reseau. La recette locale verifie les refus, le mode sandbox, la compatibilite des HMAC, l'absence de consentement sur la demande, le choix explicite, le changement de coordonnee et le rejet du rejeu. Aucun test de livraison reelle, aucune preuve positive en production.
