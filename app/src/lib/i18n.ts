import type { Locale, ThemePreset } from "./preferences";

export interface Dictionary {
  nav: {
    attendee: string;
    stall: string;
    dashboard: string;
    ariaViews: string;
  };
  home: {
    badge: string;
    title: string;
    subtitle: string;
    attendeeDesc: string;
    stallDesc: string;
    dashboardDesc: string;
  };
  offline: {
    banner: string;
  };
  scanner: {
    scanFromPhoto: string;
    readingPhoto: string;
    cameraUnavailable: string;
    photoNoCode: string;
    cancel: string;
  };
  balance: {
    passLabel: string;
    custodyFree: string;
    availableBalance: string;
    deposited: string;
    paidWithQr: string;
    claimedOnSolana: string;
    showAmounts: string;
    hideAmounts: string;
  };
  attendee: {
    pageTitle: string;
    pageDesc: string;
  };
  stall: {
    pageTitle: string;
    pageDesc: string;
  };
  dashboard: {
    liveBadge: string;
    title: string;
    subtitle: string;
    entranceQr: string;
    exportCsv: string;
    exportJson: string;
    refresh: string;
    refreshing: string;
    inVault: string;
    deposited: string;
    claimedByStalls: string;
    eventFees: string;
    refunded: string;
    remainingInVault: string;
    stallsHeading: string;
    tabsHeading: string;
    refundAll: string;
    refundingAll: string;
    refund: string;
    refunding: string;
    refundsUnlockIn: string;
    refundsUnlocked: string;
  };
  entranceQr: {
    backToDashboard: string;
    title: string;
    subtitle: string;
    presetLabel: string;
    customAmount: string;
    printPoster: string;
    copyLink: string;
    copied: string;
  };
  settings: {
    buttonLabel: string;
    title: string;
    subtitle: string;
    close: string;
    languageSection: string;
    themeSection: string;
    themes: Record<ThemePreset, { name: string; tag: string }>;
    festivalSection: string;
    privacyTitle: string;
    privacyDesc: string;
    sunlightTitle: string;
    sunlightDesc: string;
    batteryTitle: string;
    batteryDesc: string;
    hapticsTitle: string;
    hapticsDesc: string;
    networkSection: string;
    statusOnline: string;
    statusOffline: string;
    swReady: string;
    swStandby: string;
    warmCacheBtn: string;
    warmCacheDone: string;
    programIdLabel: string;
    copy: string;
    copied: string;
    resetDefaults: string;
  };
}

export const LOCALE_LABELS: Record<Locale, { code: string; native: string }> = {
  en: { code: "EN", native: "English" },
  es: { code: "ES", native: "Español" },
  fr: { code: "FR", native: "Français" },
};

export const DICTIONARIES: Record<Locale, Dictionary> = {
  en: {
    nav: {
      attendee: "Attendee",
      stall: "Stall",
      dashboard: "Dashboard",
      ariaViews: "Views",
    },
    home: {
      badge: "Solana Devnet · 0 SOL gas",
      title: "Custody-free festival payments",
      subtitle:
        "Deposit USDC once into a Solana vault nobody can touch. Pay stalls offline with QR vouchers; leftovers return to your wallet automatically.",
      attendeeDesc: "Deposit once, then pay at stalls with a QR code.",
      stallDesc: "Take payments, even with no signal.",
      dashboardDesc: "Sales, fees and balances for the event.",
    },
    offline: {
      banner: "Offline mode — verifying vouchers locally",
    },
    scanner: {
      scanFromPhoto: "Take a photo of the QR",
      readingPhoto: "Reading the photo…",
      cameraUnavailable:
        "The live camera is not available in this browser (for example inside Phantom). Take a photo of the QR instead — it works the same.",
      photoNoCode:
        "No QR code found in the photo. Try again closer, with the code filling most of the frame and in focus.",
      cancel: "Cancel",
    },
    balance: {
      passLabel: "Attendee Pass",
      custodyFree: "Custody-Free",
      availableBalance: "Available Balance",
      deposited: "Deposited",
      paidWithQr: "Paid with QR",
      claimedOnSolana: "Claimed by stalls on Solana",
      showAmounts: "Show amounts",
      hideAmounts: "Hide amounts",
    },
    attendee: {
      pageTitle: "Attendee",
      pageDesc: "Deposit once, then pay at stalls with a QR code.",
    },
    stall: {
      pageTitle: "Stall",
      pageDesc: "Take payments, even with no signal.",
    },
    dashboard: {
      liveBadge: "Live Devnet",
      title: "TAB Event Ledger",
      subtitle: "Real-time custody-free accounting directly from Solana.",
      entranceQr: "Entrance QR",
      exportCsv: "Export CSV",
      exportJson: "JSON",
      refresh: "Refresh",
      refreshing: "Refreshing…",
      inVault: "In Vault",
      deposited: "Deposited",
      claimedByStalls: "Claimed by stalls",
      eventFees: "Event fees",
      refunded: "Refunded",
      remainingInVault: "Remaining in vault",
      stallsHeading: "Stalls",
      tabsHeading: "Attendee Tabs",
      refundAll: "Refund all",
      refundingAll: "Refunding…",
      refund: "Refund",
      refunding: "Refunding…",
      refundsUnlockIn: "Refunds unlock in",
      refundsUnlocked: "Permissionless refunds unlocked",
    },
    entranceQr: {
      backToDashboard: "Back to Dashboard",
      title: "Entrance QR",
      subtitle:
        "Print this poster for the festival entrance. Any phone camera opens TAB in Phantom with a USDC deposit ready.",
      presetLabel: "Deposit amount (USDC)",
      customAmount: "Custom USDC",
      printPoster: "Print Poster",
      copyLink: "Copy Phantom Link",
      copied: "Copied!",
    },
    settings: {
      buttonLabel: "Settings",
      title: "Settings",
      subtitle: "Personalize language, theme, and live festival tools.",
      close: "Close settings",
      languageSection: "Language",
      themeSection: "App Theme",
      themes: {
        aurora: { name: "Solana Aurora", tag: "Dark" },
        light: { name: "Daylight Light", tag: "Light" },
        sunset: { name: "Festival Sunset", tag: "Warm" },
        mint: { name: "Cyber Mint", tag: "Fresh" },
        contrast: { name: "Outdoor Contrast", tag: "AAA" },
      },
      festivalSection: "Festival Innovations",
      privacyTitle: "Privacy Shield",
      privacyDesc: "Mask USDC balances in crowded festival lines.",
      sunlightTitle: "Sunlight QR Boost",
      sunlightDesc: "High-contrast frame & Level-H error correction for outdoor sun.",
      batteryTitle: "Festival Battery Saver",
      batteryDesc: "Disable heavy aurora blur & motion to last all night.",
      hapticsTitle: "Haptic Feedback",
      hapticsDesc: "Subtle vibration feedback on taps and toggles.",
      networkSection: "Offline & Chain Diagnostics",
      statusOnline: "Online",
      statusOffline: "Offline",
      swReady: "Offline cache active",
      swStandby: "Cache standby",
      warmCacheBtn: "Pre-cache offline routes",
      warmCacheDone: "Offline routes cached!",
      programIdLabel: "Solana Program",
      copy: "Copy",
      copied: "Copied",
      resetDefaults: "Reset defaults",
    },
  },
  es: {
    nav: {
      attendee: "Asistente",
      stall: "Puesto",
      dashboard: "Panel",
      ariaViews: "Vistas",
    },
    home: {
      badge: "Solana Devnet · 0 SOL de gas",
      title: "Pagos sin custodia para festivales",
      subtitle:
        "Deposita USDC una vez en una bóveda de Solana que nadie puede tocar. Paga en puestos sin señal con códigos QR; lo que sobra vuelve a tu wallet automáticamente.",
      attendeeDesc: "Deposita una vez y paga en puestos con un código QR.",
      stallDesc: "Cobra pagos al instante, incluso sin señal.",
      dashboardDesc: "Ventas, comisiones y saldos del evento en vivo.",
    },
    offline: {
      banner: "Modo sin conexión — verificando vouchers localmente",
    },
    scanner: {
      scanFromPhoto: "Tomar foto del QR",
      readingPhoto: "Leyendo la foto…",
      cameraUnavailable:
        "La cámara en vivo no está disponible en este navegador (por ejemplo dentro de Phantom). Tomá una foto del QR: funciona igual.",
      photoNoCode:
        "No se encontró un código QR en la foto. Probá de nuevo más cerca, con el código ocupando casi todo el cuadro y bien enfocado.",
      cancel: "Cancelar",
    },
    balance: {
      passLabel: "Pase de Asistente",
      custodyFree: "Sin Custodia",
      availableBalance: "Saldo Disponible",
      deposited: "Depositado",
      paidWithQr: "Pagado con QR",
      claimedOnSolana: "Cobrado por puestos en Solana",
      showAmounts: "Mostrar montos",
      hideAmounts: "Ocultar montos",
    },
    attendee: {
      pageTitle: "Asistente",
      pageDesc: "Deposita una vez y paga en puestos con un código QR.",
    },
    stall: {
      pageTitle: "Puesto",
      pageDesc: "Cobra pagos al instante, incluso sin señal.",
    },
    dashboard: {
      liveBadge: "Devnet en vivo",
      title: "Libro Contable TAB",
      subtitle: "Contabilidad sin custodia en tiempo real directamente desde Solana.",
      entranceQr: "QR de Entrada",
      exportCsv: "Exportar CSV",
      exportJson: "JSON",
      refresh: "Actualizar",
      refreshing: "Actualizando…",
      inVault: "En Bóveda",
      deposited: "Depositado",
      claimedByStalls: "Cobrado por puestos",
      eventFees: "Comisión del evento",
      refunded: "Reembolsado",
      remainingInVault: "Restante en bóveda",
      stallsHeading: "Puestos",
      tabsHeading: "Cuentas de Asistentes",
      refundAll: "Reembolsar todo",
      refundingAll: "Reembolsando…",
      refund: "Reembolsar",
      refunding: "Reembolsando…",
      refundsUnlockIn: "Reembolsos disponibles en",
      refundsUnlocked: "Reembolsos sin permiso habilitados",
    },
    entranceQr: {
      backToDashboard: "Volver al Panel",
      title: "QR de Entrada",
      subtitle:
        "Imprime este póster para la entrada del festival. Cualquier cámara abre TAB en Phantom con el depósito de USDC listo.",
      presetLabel: "Monto de depósito (USDC)",
      customAmount: "USDC personalizado",
      printPoster: "Imprimir Póster",
      copyLink: "Copiar enlace Phantom",
      copied: "¡Copiado!",
    },
    settings: {
      buttonLabel: "Ajustes",
      title: "Ajustes",
      subtitle: "Personaliza idioma, tema y herramientas para festivales.",
      close: "Cerrar ajustes",
      languageSection: "Idioma",
      themeSection: "Tema de la App",
      themes: {
        aurora: { name: "Solana Aurora", tag: "Oscuro" },
        light: { name: "Modo Claro", tag: "Claro" },
        sunset: { name: "Atardecer Festival", tag: "Cálido" },
        mint: { name: "Cyber Mint", tag: "Fresco" },
        contrast: { name: "Alto Contraste", tag: "AAA" },
      },
      festivalSection: "Funciones Innovadoras",
      privacyTitle: "Escudo de Privacidad",
      privacyDesc: "Oculta tus saldos en USDC en filas llenas de gente.",
      sunlightTitle: "QR Modo Sol Exterior",
      sunlightDesc: "Marco blanco reforzado y corrección Nivel H bajo luz intensa.",
      batteryTitle: "Ahorro de Batería Festival",
      batteryDesc: "Desactiva desenfoques pesados para aguantar toda la noche.",
      hapticsTitle: "Respuesta Háptica",
      hapticsDesc: "Vibración sutil al tocar botones e interruptores.",
      networkSection: "Diagnóstico Offline y Red",
      statusOnline: "En línea",
      statusOffline: "Sin conexión",
      swReady: "Caché offline activa",
      swStandby: "Caché en espera",
      warmCacheBtn: "Precargar rutas offline",
      warmCacheDone: "¡Rutas offline listas!",
      programIdLabel: "Programa Solana",
      copy: "Copiar",
      copied: "Copiado",
      resetDefaults: "Restablecer valores",
    },
  },
  fr: {
    nav: {
      attendee: "Participant",
      stall: "Stand",
      dashboard: "Tableau",
      ariaViews: "Vues",
    },
    home: {
      badge: "Solana Devnet · 0 SOL de frais",
      title: "Paiements sans garde pour festivals",
      subtitle:
        "Déposez vos USDC une fois dans un coffre Solana intouchable. Payez aux stands hors ligne par QR ; le reste revient automatiquement dans votre portefeuille.",
      attendeeDesc: "Déposez une fois, puis payez aux stands avec un QR code.",
      stallDesc: "Encaissez des paiements, même sans réseau.",
      dashboardDesc: "Ventes, frais et soldes de l'événement en direct.",
    },
    offline: {
      banner: "Mode hors ligne — vérification locale des bons",
    },
    scanner: {
      scanFromPhoto: "Prendre une photo du QR",
      readingPhoto: "Lecture de la photo…",
      cameraUnavailable:
        "La caméra en direct n'est pas disponible dans ce navigateur (par exemple dans Phantom). Prenez plutôt une photo du QR : cela fonctionne de la même façon.",
      photoNoCode:
        "Aucun code QR trouvé sur la photo. Réessayez de plus près, avec le code bien net et occupant presque tout le cadre.",
      cancel: "Annuler",
    },
    balance: {
      passLabel: "Pass Participant",
      custodyFree: "Sans Garde",
      availableBalance: "Solde Disponible",
      deposited: "Déposé",
      paidWithQr: "Payé par QR",
      claimedOnSolana: "Réclamé par les stands sur Solana",
      showAmounts: "Afficher les montants",
      hideAmounts: "Masquer les montants",
    },
    attendee: {
      pageTitle: "Participant",
      pageDesc: "Déposez une fois, puis payez aux stands avec un QR code.",
    },
    stall: {
      pageTitle: "Stand",
      pageDesc: "Encaissez des paiements, même sans réseau.",
    },
    dashboard: {
      liveBadge: "Devnet en direct",
      title: "Grand Livre TAB",
      subtitle: "Comptabilité sans garde en temps réel directement depuis Solana.",
      entranceQr: "QR d'Entrée",
      exportCsv: "Exporter CSV",
      exportJson: "JSON",
      refresh: "Actualiser",
      refreshing: "Actualisation…",
      inVault: "Dans le Coffre",
      deposited: "Déposé",
      claimedByStalls: "Réclamé par stands",
      eventFees: "Frais événement",
      refunded: "Remboursé",
      remainingInVault: "Restant en coffre",
      stallsHeading: "Stands",
      tabsHeading: "Comptes Participants",
      refundAll: "Tout rembourser",
      refundingAll: "Remboursement…",
      refund: "Rembourser",
      refunding: "Remboursement…",
      refundsUnlockIn: "Remboursements dans",
      refundsUnlocked: "Remboursements sans permission activés",
    },
    entranceQr: {
      backToDashboard: "Retour au Tableau",
      title: "QR d'Entrée",
      subtitle:
        "Imprimez cette affiche pour l'entrée du festival. Tout téléphone ouvre TAB dans Phantom avec le dépôt USDC prêt.",
      presetLabel: "Montant du dépôt (USDC)",
      customAmount: "USDC personnalisé",
      printPoster: "Imprimer l'Affiche",
      copyLink: "Copier le lien Phantom",
      copied: "Copié !",
    },
    settings: {
      buttonLabel: "Paramètres",
      title: "Paramètres",
      subtitle: "Personnalisez la langue, le thème et les outils festival.",
      close: "Fermer les paramètres",
      languageSection: "Langue",
      themeSection: "Thème de l'App",
      themes: {
        aurora: { name: "Solana Aurora", tag: "Sombre" },
        light: { name: "Mode Clair", tag: "Clair" },
        sunset: { name: "Coucher Festival", tag: "Chaud" },
        mint: { name: "Cyber Mint", tag: "Frais" },
        contrast: { name: "Haut Contraste", tag: "AAA" },
      },
      festivalSection: "Fonctions Innovantes",
      privacyTitle: "Bouclier Privé",
      privacyDesc: "Masque vos soldes USDC dans les files d'attente bondées.",
      sunlightTitle: "Boost QR Plein Soleil",
      sunlightDesc: "Cadre blanc renforcé et correction Niveau H en extérieur.",
      batteryTitle: "Économie Batterie Festival",
      batteryDesc: "Désactive les flous lourds pour tenir toute la nuit.",
      hapticsTitle: "Retour Haptique",
      hapticsDesc: "Légère vibration lors des actions et réglages.",
      networkSection: "Diagnostic Hors Ligne & Réseau",
      statusOnline: "En ligne",
      statusOffline: "Hors ligne",
      swReady: "Cache hors ligne actif",
      swStandby: "Cache en attente",
      warmCacheBtn: "Précharger les routes hors ligne",
      warmCacheDone: "Routes hors ligne prêtes !",
      programIdLabel: "Programme Solana",
      copy: "Copier",
      copied: "Copié",
      resetDefaults: "Réinitialiser",
    },
  },
};

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES.en;
}
