(function () {
  "use strict";

  // Menu mobile
  var navToggle = document.getElementById("navToggle");
  var siteNav = document.getElementById("siteNav");

  if (navToggle && siteNav) {
    navToggle.addEventListener("click", function () {
      var isOpen = siteNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    siteNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        siteNav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Header : se cache en descendant, revient en remontant
  var header = document.querySelector(".site-header");
  if (header) {
    var lastY = window.scrollY;
    var ticking = false;

    var updateHeader = function () {
      var y = window.scrollY;
      var menuOpen = siteNav && siteNav.classList.contains("is-open");
      if (!menuOpen && y > lastY && y > header.offsetHeight * 1.5) {
        header.classList.add("site-header--hidden");
      } else {
        header.classList.remove("site-header--hidden");
      }
      lastY = y;
      ticking = false;
    };

    window.addEventListener(
      "scroll",
      function () {
        if (!ticking) {
          window.requestAnimationFrame(updateHeader);
          ticking = true;
        }
      },
      { passive: true }
    );
  }

  // Verre de progression de lecture : se remplit avec le scroll
  var wineLiquid = document.querySelector("[data-wine-progress-liquid]");
  if (wineLiquid) {
    var wineTicking = false;
    var maxLiquidHeight = 40;
    var liquidBottom = 45;

    var updateWineProgress = function () {
      var scrollTop = window.scrollY;
      var docHeight = document.documentElement.scrollHeight - window.innerHeight;
      var fraction = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      var h = fraction * maxLiquidHeight;
      wineLiquid.setAttribute("height", h.toFixed(2));
      wineLiquid.setAttribute("y", (liquidBottom - h).toFixed(2));
      wineTicking = false;
    };

    window.addEventListener(
      "scroll",
      function () {
        if (!wineTicking) {
          window.requestAnimationFrame(updateWineProgress);
          wineTicking = true;
        }
      },
      { passive: true }
    );
    window.addEventListener("resize", updateWineProgress);
    updateWineProgress();
  }

  // Carrousel d'avis
  var reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function initCarousel(root) {
    var track = root.querySelector("[data-carousel-track]");
    var slides = Array.prototype.slice.call(root.querySelectorAll(".carousel__slide"));
    var prevBtn = root.querySelector("[data-carousel-prev]");
    var nextBtn = root.querySelector("[data-carousel-next]");
    var progressFill = root.querySelector("[data-carousel-progress]");
    var status = root.querySelector("[data-carousel-status]");
    var count = slides.length;
    if (!track || count === 0) return;

    var index = 0;
    var timer = null;
    var autoplayDelay = 6000;
    var isPointerDown = false;

    function updateUI() {
      if (progressFill) {
        progressFill.style.width = (100 / count) + "%";
        progressFill.style.transform = "translateX(" + index * 100 + "%)";
      }
      if (status) {
        status.textContent = "Avis " + (index + 1) + " sur " + count;
      }
    }

    function goTo(i, behavior) {
      index = (i + count) % count;
      track.scrollTo({ left: index * track.clientWidth, behavior: behavior || "smooth" });
      updateUI();
    }

    function next() { goTo(index + 1); resetAutoplay(); }
    function prev() { goTo(index - 1); resetAutoplay(); }

    function startAutoplay() {
      if (reduceMotionQuery.matches || count <= 1) return;
      stopAutoplay();
      timer = window.setInterval(function () { goTo(index + 1); }, autoplayDelay);
    }
    function stopAutoplay() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }
    function resetAutoplay() { stopAutoplay(); startAutoplay(); }

    if (prevBtn) prevBtn.addEventListener("click", prev);
    if (nextBtn) nextBtn.addEventListener("click", next);

    // Garde l'index à jour quand l'utilisateur swipe/scrolle à la main
    var scrollTicking = false;
    track.addEventListener(
      "scroll",
      function () {
        if (scrollTicking) return;
        scrollTicking = true;
        window.requestAnimationFrame(function () {
          var width = track.clientWidth || 1;
          var i = Math.round(track.scrollLeft / width);
          i = Math.max(0, Math.min(count - 1, i));
          if (i !== index) {
            index = i;
            updateUI();
          }
          scrollTicking = false;
        });
      },
      { passive: true }
    );

    // Navigation clavier (flèches gauche/droite)
    root.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { next(); }
      else if (e.key === "ArrowLeft") { prev(); }
    });

    // Pause au survol / au focus / pendant une interaction tactile
    root.addEventListener("mouseenter", stopAutoplay);
    root.addEventListener("mouseleave", startAutoplay);
    root.addEventListener("focusin", stopAutoplay);
    root.addEventListener("focusout", function (e) {
      if (!root.contains(e.relatedTarget)) startAutoplay();
    });
    track.addEventListener("pointerdown", function () {
      isPointerDown = true;
      stopAutoplay();
    });
    window.addEventListener("pointerup", function () {
      if (isPointerDown) {
        isPointerDown = false;
        resetAutoplay();
      }
    });

    reduceMotionQuery.addEventListener("change", function () {
      if (reduceMotionQuery.matches) stopAutoplay();
      else startAutoplay();
    });

    window.addEventListener("resize", function () {
      goTo(index, "auto");
    });

    updateUI();
    startAutoplay();
  }

  document.querySelectorAll("[data-carousel]").forEach(initCarousel);

  // Formulaire de réservation / devis : envoi par e-mail via FormSubmit
  var FORM_ENDPOINT = "https://formsubmit.co/ajax/contact.nrdiffusion@gmail.com";
  var BASE_URL = "https://tqaaffgopecaixrjcvbi.supabase.co";
  var BASE_CLE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRxYWFmZmdvcGVjYWl4cmpjdmJpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0NzY4MDgsImV4cCI6MjExMTA1MjgwOH0.l8TBanpiQIQnvHqRCgT-WpvmOXn5PKcmtC374TknVPQ";
  var contactForm = document.getElementById("contactForm");
  if (contactForm) {
    var statusEl = contactForm.querySelector("[data-form-status]");
    var submitBtn = contactForm.querySelector(".form__submit");

    var champsCreneau = contactForm.querySelectorAll("[data-creneau]");
    var sujetEl = contactForm.querySelector('[name="subject"]');
    // Date et heure obligatoires pour une table ou une privatisation
    function majCreneau() {
      var v = sujetEl ? sujetEl.value : "";
      var oblig = v === "Réservation table" || v === "Privatisation / événement";
      Array.prototype.forEach.call(champsCreneau, function (c) { c.required = oblig; });
    }
    var dateEl = contactForm.querySelector('[name="date"]');
    if (dateEl) { try { dateEl.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10); } catch (err) {} }
    if (sujetEl) sujetEl.addEventListener("change", majCreneau);
    majCreneau();

    // Désactive le bouton tant que tous les champs obligatoires ne sont pas remplis
    function checkFormValidity() {
      var allFilled = Array.prototype.every.call(
        contactForm.querySelectorAll("[required]"),
        function (field) { return field.value.trim() !== ""; }
      );
      if (submitBtn) submitBtn.disabled = !allFilled;
    }
    checkFormValidity();
    contactForm.addEventListener("input", checkFormValidity);
    contactForm.addEventListener("change", checkFormValidity);

    function showStatus(text, state) {
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.setAttribute("data-state", state);
      statusEl.hidden = false;
    }
    var MESSAGES_ERREUR = {
      telephone: "Ce numéro de téléphone ne semble pas valide.",
      email: "Cette adresse e-mail ne semble pas valide.",
      creneau: "Indiquez la date et l'heure souhaitées.",
      date: "Cette date n'est pas valide (elle doit être à venir).",
      heure: "Cette heure n'est pas valide.",
      personnes: "Indiquez le nombre de personnes."
    };

    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();

      var get = function (name) {
        var el = contactForm.querySelector('[name="' + name + '"]');
        return el ? el.value.trim() : "";
      };

      // Anti-spam : le champ caché doit rester vide
      if (get("bot-field") !== "") return;

      var subject = get("subject") || "Demande";
      var payload = {
        "Nom": get("name"),
        "Email": get("email"),
        "Téléphone": get("phone"),
        "Objet": subject,
        "Date souhaitée": get("date"),
        "Heure": get("time"),
        "Nombre de personnes": get("guests"),
        "Commentaire / préférences": get("message"),
        _subject: "Le Millésime — " + subject + " — " + get("name"),
        _replyto: get("email"),
        _template: "table",
        _captcha: "false"
      };

      if (submitBtn) submitBtn.disabled = true;
      if (statusEl) {
        statusEl.hidden = true;
        statusEl.removeAttribute("data-state");
      }

      // 1) Enregistrement dans le tableau de bord + SMS au bar et au client
      var enBase = fetch(BASE_URL + "/functions/v1/reservation", {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": BASE_CLE, "Authorization": "Bearer " + BASE_CLE },
        body: JSON.stringify({
          nom: get("name"), email: get("email"), telephone: get("phone"), objet: subject,
          date: get("date"), heure: get("time"), personnes: get("guests"), commentaire: get("message")
        })
      }).then(function (r) { return r.json().catch(function () { return {}; }); })
        .catch(function () { return { erreur: "reseau" }; });

      enBase.then(function (res) {
        if (res && MESSAGES_ERREUR[res.erreur]) {
          showStatus(MESSAGES_ERREUR[res.erreur], "error");
          if (submitBtn) submitBtn.disabled = false;
          return;
        }
        // 2) Notification par e-mail (en plus du SMS)
        var parMail = fetch(FORM_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload)
        })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) { return !!data && String(data.success) === "true"; })
          .catch(function () { return false; });

        parMail.then(function (mailOk) {
          if (!(res && res.ok) && !mailOk) {
            showStatus("L'envoi a échoué. Réessayez, appelez-nous au 06 70 10 94 54 ou écrivez-nous sur Instagram.", "error");
            if (submitBtn) submitBtn.disabled = false;
            return;
          }
          contactForm.reset();
          contactForm.hidden = true;
          showStatus("Merci, votre demande a bien été envoyée" + (res && res.sms_client ? " : vous allez recevoir un SMS de confirmation de réception." : ". On vous répond très vite."), "success");
        });
      });
    });
  }

  // Fenêtre « Tournez la roue » à l'arrivée sur le site
  // (page d'accueil uniquement, une fois par visite, jamais si la personne a déjà joué)
  var roueOuverte = false;
  (function () {
    var surAccueil = document.body && document.body.getAttribute("data-roue-popup") === "1";
    var dejaJoue = false, dejaFerme = false;
    try {
      dejaJoue = !!window.localStorage.getItem("millesime-roue-v1");
      dejaFerme = window.sessionStorage.getItem("millesime-roue-fermee") === "1";
    } catch (err) {}
    if (!surAccueil || dejaJoue || dejaFerme) return;

    roueOuverte = true;
    var modal = document.createElement("div");
    modal.className = "roue-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Tournez la roue du Millésime");
    modal.innerHTML =
      '<div class="roue-modal__fond" data-roue-fermer></div>' +
      '<div class="roue-modal__boite">' +
      '<button type="button" class="roue-modal__fermer" data-roue-fermer aria-label="Fermer">×</button>' +
      '<iframe class="roue-modal__frame" src="roue.html?embed=1" title="Tournez la roue du Millésime" loading="eager"></iframe>' +
      '</div>';

    var fermer = function () {
      modal.classList.remove("is-visible");
      document.documentElement.classList.remove("roue-modal-ouverte");
      try { window.sessionStorage.setItem("millesime-roue-fermee", "1"); } catch (err) {}
      window.setTimeout(function () { modal.remove(); }, 400);
      document.removeEventListener("keydown", surTouche);
    };
    var surTouche = function (e) { if (e.key === "Escape") fermer(); };

    // La fenêtre est ajoutée tout de suite (invisible) pour que la roue se charge en avance,
    // puis affichée 1 seconde après l'arrivée sur la page.
    modal.style.visibility = "hidden";
    document.body.appendChild(modal);
    var attente = Math.max(0, 1000 - (window.performance ? window.performance.now() : 0));
    window.setTimeout(function () {
      modal.style.visibility = "";
      document.documentElement.classList.add("roue-modal-ouverte");
      window.requestAnimationFrame(function () { modal.classList.add("is-visible"); });
      modal.querySelectorAll("[data-roue-fermer]").forEach(function (el) { el.addEventListener("click", fermer); });
      document.addEventListener("keydown", surTouche);
      var btnFermer = modal.querySelector(".roue-modal__fermer");
      if (btnFermer) btnFermer.focus();
    }, attente);
  })();

  // Popup de réservation (une fois par session)
  var popup = document.getElementById("reservePopup");
  if (popup && !roueOuverte) {
    var STORAGE_KEY = "millesime-reserve-popup-seen";
    var alreadySeen = false;
    try { alreadySeen = window.sessionStorage.getItem(STORAGE_KEY) === "1"; } catch (err) {}

    if (!alreadySeen) {
      var closeBtn = popup.querySelector("[data-reserve-popup-close]");
      var ctaLink = popup.querySelector("[data-reserve-popup-cta]");

      var markSeen = function () {
        try { window.sessionStorage.setItem(STORAGE_KEY, "1"); } catch (err) {}
      };

      var hidePopup = function () {
        popup.classList.remove("is-visible");
        markSeen();
        window.setTimeout(function () { popup.hidden = true; }, 650);
      };

      window.setTimeout(function () {
        popup.hidden = false;
        window.requestAnimationFrame(function () {
          popup.classList.add("is-visible");
        });
      }, 3500);

      if (closeBtn) closeBtn.addEventListener("click", hidePopup);
      if (ctaLink) ctaLink.addEventListener("click", markSeen);
    }
  }

  // Révélation douce au scroll
  var revealEls = document.querySelectorAll("[data-reveal]");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (revealEls.length && "IntersectionObserver" in window && !reduceMotion) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );

    revealEls.forEach(function (el) { observer.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-visible"); });
  }
})();
