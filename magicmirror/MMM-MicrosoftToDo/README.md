# Microsoft To Do pour Miroir Manager

Adaptation de [MMM-MicrosoftToDo](https://github.com/thobach/MMM-MicrosoftToDo), sous licence MIT. Cette version lit les tâches via Microsoft Graph et conserve les jetons sur le Pi. Elle ne modifie pas les tâches.

La connexion personnelle utilise le flux de code d’appareil de Microsoft. Dans Microsoft Entra, inscris une application pour les comptes Microsoft personnels, active les flux de client public et ajoute l’autorisation déléguée Microsoft Graph `Tasks.Read`. Saisis uniquement l’identifiant d’application dans Miroir Manager, puis suis la connexion Microsoft.

Les réglages permettent de choisir une liste, le nombre de tâches et l’affichage des échéances.
