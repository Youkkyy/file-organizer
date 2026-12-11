const TIME_FORMAT = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

function buildTrayTemplate({ paused, until, onOpen, onOrganize, onTogglePause, onQuit }) {
  return [
    { label: "Ouvrir", click: onOpen },
    { label: "Ranger maintenant", click: onOrganize },
    ...(paused && until
      ? [{ label: `En pause jusqu'à ${TIME_FORMAT.format(new Date(until))}`, enabled: false }]
      : []),
    {
      label: paused ? "Reprendre les rangements automatiques" : "Mettre en pause 1 h",
      click: onTogglePause,
    },
    { type: "separator" },
    { label: "Quitter", click: onQuit },
  ];
}

module.exports = { buildTrayTemplate };
