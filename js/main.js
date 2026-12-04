"use strict";

/* ==========================================
   PHOTO CONFIGURATION

   Add another base name to add another photo.

   Example:
   "photo-09"

   Supported extensions:
   jpg, jpeg, png, webp, svg

   The order of extensions is intentional.
   ========================================== */

const PHOTOS = Array.from(
  { length: 20 },
  (_, i) => `photo-${String(i + 1).padStart(2, "0")}`
);

const IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
  ".svg"
];

const HEIC_CONVERTER_URL =
  "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";

let heicConverterPromise = null;

function loadHeicConverter() {

  if (window.heic2any) return Promise.resolve();

  if (!heicConverterPromise) {

    heicConverterPromise = new Promise((resolve, reject) => {

      const script = document.createElement("script");

      script.src = HEIC_CONVERTER_URL;
      script.onload = resolve;
      script.onerror = () => {
        heicConverterPromise = null;
        reject(new Error("heic2any failed to load"));
      };

      document.head.appendChild(script);

    });

  }

  return heicConverterPromise;

}

// Fetches a HEIC/HEIF file and converts it to a JPEG object URL.
async function convertHeicToUrl(path) {

  const response = await fetch(path);

  if (!response.ok) throw new Error("HEIC not found: " + path);

  const sourceBlob = await response.blob();

  await loadHeicConverter();

  let converted = await window.heic2any({
    blob: sourceBlob,
    toType: "image/jpeg",
    quality: 0.85
  });

  if (Array.isArray(converted)) converted = converted[0];

  return URL.createObjectURL(converted);

}

const REDUCED_MOTION = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;


/* ==========================================
   IMAGE LOADER
   ========================================== */

function loadImageWithFallback(img, basePath, onLoaded) {

  let extensionIndex = 0;

  function tryNextExtension() {

    if (extensionIndex >= IMAGE_EXTENSIONS.length) {
      console.error("Unable to load image:", basePath);
      return;
    }

    const extension = IMAGE_EXTENSIONS[extensionIndex];

    extensionIndex++;

    const candidate = basePath + extension;

    // HEIC / HEIF: convert to JPEG first, then display.
    if (/\.(heic|heif)$/i.test(extension)) {

      convertHeicToUrl(candidate)
        .then(objectUrl => {

          img.onload = () => {
            img.dataset.resolvedSrc = objectUrl;

            if (typeof onLoaded === "function") {
              onLoaded(objectUrl);
            }
          };

          img.onerror = tryNextExtension;

          img.src = objectUrl;

        })
        .catch(tryNextExtension);

      return;

    }

    img.onload = () => {
      img.dataset.resolvedSrc = candidate;

      if (typeof onLoaded === "function") {
        onLoaded(candidate);
      }
    };

    img.onerror = tryNextExtension;

    img.src = candidate;
  }

  tryNextExtension();
}


/* ==========================================
   ENVELOPE AND PAGE UNLOCK
   ========================================== */

const envelopeButton = document.getElementById("envelope-button");
const birthdaySection = document.getElementById("birthday-section");

let pageUnlocked = false;

document.body.classList.add("locked");

envelopeButton.addEventListener("click", () => {

  if (pageUnlocked) return;

  pageUnlocked = true;

  envelopeButton.classList.add("opening");

  // Start music from the envelope tap gesture.
  startMusic();

  // Unlock page scrolling after the envelope animation.
  window.setTimeout(() => {

    document.body.classList.remove("locked");

    birthdaySection.scrollIntoView({
      behavior: REDUCED_MOTION ? "auto" : "smooth",
      block: "start"
    });

    initializeLetterAnimation();

  }, 850);

});


/* ==========================================
   BABY IMAGE
   ========================================== */

const babyImage = document.getElementById("baby-photo");

loadImageWithFallback(
  babyImage,
  "assets/images/baby"
);


/* ==========================================
   LETTER ANIMATION
   Reads all actual text from index.html.
   ========================================== */

let letterAnimationStarted = false;

function initializeLetterAnimation() {

  if (letterAnimationStarted) return;

  letterAnimationStarted = true;

  const letter = document.querySelector(".birthday-letter");

  if (!letter) return;

  if (REDUCED_MOTION) return;

  const textElements = letter.querySelectorAll(
    ".letter-greeting, .letter-body p, .letter-signoff span"
  );

  let wordCounter = 0;

  textElements.forEach(element => {

    const originalText = element.textContent.trim();

    if (!originalText) return;

    const words = originalText.split(/\s+/);

    element.textContent = "";

    words.forEach((word, index) => {

      const span = document.createElement("span");

      span.className = "reveal-word";
      span.textContent = word;

      element.appendChild(span);

      if (index !== words.length - 1) {
        element.appendChild(document.createTextNode(" "));
      }

      const delay = wordCounter * 42;

      window.setTimeout(() => {
        span.classList.add("visible");
      }, delay);

      wordCounter++;

    });

  });

  letter.classList.add("reveal-ready");
}


/* ==========================================
   MATTER.JS BOTTLE PHYSICS
   ========================================== */

const canvas = document.getElementById("bottle-canvas");
const shakeButton = document.getElementById("shake-button");

const bottleImages = [];
const bottleCaptions = [];
const viewedPhotos = new Set();

let engine = null;
let renderFrame = null;
let bottleBodies = [];
let bottleWalls = [];
let mouseConstraint = null;

let bottleWidth = 0;
let bottleHeight = 0;

let bottleInitialized = false;

const {
  Engine,
  Bodies,
  Body,
  Composite,
  Constraint,
  Mouse,
  MouseConstraint,
  Query
} = window.Matter || {};


/* ==========================================
   PHOTO DATA FROM INDEX.HTML
   ========================================== */

function getPhotoCaption(baseName) {

  const figure = document.querySelector(
    `#photo-data figure[data-photo="${baseName}"]`
  );

  return figure
    ? figure.querySelector("figcaption")?.textContent.trim() || ""
    : "";

}


/* ==========================================
   PRELOAD BOTTLE THUMBNAILS
   ========================================== */

function preparePhotos() {

  PHOTOS.forEach((baseName, index) => {

    const image = new Image();

    image.alt = `Memory photograph ${index + 1}`;

    // Thumbnails are drawn on the canvas, so they must load right away.
    // (loading="lazy" on a detached Image can leave it unloaded.)
    image.loading = "eager";

    loadImageWithFallback(
      image,
      `assets/photos/${baseName}`,
      () => {
        // Image is ready for the bottle renderer.
      }
    );

    bottleImages.push(image);

    bottleCaptions.push(getPhotoCaption(baseName));

  });

}


/* ==========================================
   BOTTLE DIMENSIONS
   ========================================== */

function getBottleDimensions() {

  const rect = canvas.getBoundingClientRect();

  bottleWidth = rect.width;
  bottleHeight = rect.height;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(bottleWidth * dpr);
  canvas.height = Math.round(bottleHeight * dpr);

  const context = canvas.getContext("2d");

  context.setTransform(dpr, 0, 0, dpr, 0, 0);

}


/* ==========================================
   BOTTLE SHAPE WALLS

   The walls approximate the interior bottle
   silhouette with connected static segments.
   ========================================== */

function createBottleWalls() {

  bottleWalls = [];

  const w = bottleWidth;
  const h = bottleHeight;

  const scaleX = w / 340;
  const scaleY = h / 460;

  function point(x, y) {
    return {
      x: x * scaleX,
      y: y * scaleY
    };
  }

  const leftSide = [
    point(145, 55),
    point(145, 95),
    point(126, 132),
    point(93, 160),
    point(68, 195),
    point(55, 235),
    point(49, 300),
    point(43, 370),
    point(43, 405),
    point(60, 425)
  ];

  const rightSide = [
    point(195, 55),
    point(195, 95),
    point(214, 132),
    point(247, 160),
    point(272, 195),
    point(285, 235),
    point(291, 300),
    point(297, 370),
    point(297, 405),
    point(280, 425)
  ];

  function makeSegment(a, b) {

    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const length = Math.sqrt(dx * dx + dy * dy);

    const angle = Math.atan2(dy, dx);

    return Bodies.rectangle(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      length + 3,
      12,
      {
        isStatic: true,
        angle,
        friction: 0.25,
        restitution: 0.3,
        label: "bottle-wall"
      }
    );

  }

  for (let i = 0; i < leftSide.length - 1; i++) {
    bottleWalls.push(
      makeSegment(leftSide[i], leftSide[i + 1])
    );
  }

  for (let i = 0; i < rightSide.length - 1; i++) {
    bottleWalls.push(
      makeSegment(rightSide[i], rightSide[i + 1])
    );
  }

  // Bottom of the bottle.
  bottleWalls.push(
    Bodies.rectangle(
      w / 2,
      429 * scaleY,
      235 * scaleX,
      12,
      {
        isStatic: true,
        label: "bottle-floor"
      }
    )
  );

  // Small top boundary beneath the cork.
  bottleWalls.push(
    Bodies.rectangle(
      w / 2,
      58 * scaleY,
      65 * scaleX,
      10,
      {
        isStatic: true,
        label: "bottle-neck"
      }
    )
  );

  Composite.add(engine.world, bottleWalls);

}


/* ==========================================
   CREATE PHOTO TILES
   ========================================== */

function createPhotoBodies() {

  const count = Math.min(PHOTOS.length, 20);

  bottleBodies = [];

  const scaleX = bottleWidth / 340;
  const scaleY = bottleHeight / 460;

  // Smaller tiles so 20 fit comfortably inside the bottle.
  const tileSize = Math.max(
    24,
    Math.min(38, 34 * scaleX)
  );

  const columns = 5;
  const gap = tileSize * 1.12;

  for (let i = 0; i < count; i++) {

    const column = i % columns;
    const row = Math.floor(i / columns);

    const x = bottleWidth / 2 +
      (column - (columns - 1) / 2) * gap +
      (Math.random() - 0.5) * 4;

    // Start stacked inside the lower body of the bottle.
    const y = 405 * scaleY - row * gap;

    const body = Bodies.rectangle(
      x,
      y,
      tileSize,
      tileSize,
      {
        chamfer: {
          radius: 5
        },
        restitution: 0.5,
        friction: 0.25,
        frictionAir: 0.008,
        density: 0.0015,
        label: `photo-${i}`,
        plugin: {
          photoIndex: i
        }
      }
    );

    bottleBodies.push(body);

  }

  Composite.add(engine.world, bottleBodies);

}


/* ==========================================
   MOUSE / TOUCH DRAGGING
   ========================================== */

function setupDragging() {

  const mouse = Mouse.create(canvas);

  mouse.pixelRatio = 1;

  mouseConstraint = MouseConstraint.create(
    engine,
    {
      mouse,
      constraint: {
        stiffness: 0.18,
        damping: 0.1,
        render: {
          visible: false
        }
      }
    }
  );

  Composite.add(engine.world, mouseConstraint);

  // Disable Matter's default wheel handling.
  mouseConstraint.mouse.element.removeEventListener(
    "mousewheel",
    mouseConstraint.mouse.mousewheel
  );

}


/* ==========================================
   DRAW ROUNDED IMAGE TILE
   ========================================== */

function roundedRect(ctx, x, y, width, height, radius) {

  const r = Math.min(radius, width / 2, height / 2);

  ctx.beginPath();

  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);

  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(
    x + width,
    y + height,
    x + width - r,
    y + height
  );

  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(
    x,
    y + height,
    x,
    y + height - r
  );

  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);

  ctx.closePath();

}


/* ==========================================
   RENDER PHYSICS CANVAS
   ========================================== */

function drawBottle() {

  if (!engine || !canvas) return;

  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, bottleWidth, bottleHeight);

  bottleBodies.forEach(body => {

    const index = body.plugin.photoIndex;

    const image = bottleImages[index];

    const imageReady =
      image && image.complete && image.naturalWidth > 0;

    const isViewed = viewedPhotos.has(index);

    const size = body.bounds.max.x - body.bounds.min.x;

    const tileSize = size;

    ctx.save();

    ctx.translate(body.position.x, body.position.y);

    ctx.rotate(body.angle);

    // Alternate green and white photo frames.
    const frameColor = index % 2 === 0
      ? "#7b8a43"
      : "#fff8eb";

    roundedRect(
      ctx,
      -tileSize / 2,
      -tileSize / 2,
      tileSize,
      tileSize,
      6
    );

    ctx.fillStyle = frameColor;
    ctx.shadowColor = "rgba(0,0,0,.18)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.fill();

    ctx.shadowColor = "transparent";

    ctx.save();

    roundedRect(
      ctx,
      -tileSize / 2 + 3,
      -tileSize / 2 + 3,
      tileSize - 6,
      tileSize - 6,
      4
    );

    ctx.clip();

    if (imageReady) {

      // Square-crop every thumbnail.
      const sourceSize = Math.min(
        image.naturalWidth,
        image.naturalHeight
      );

      const sx = (image.naturalWidth - sourceSize) / 2;
      const sy = (image.naturalHeight - sourceSize) / 2;

      ctx.drawImage(
        image,
        sx,
        sy,
        sourceSize,
        sourceSize,
        -tileSize / 2 + 3,
        -tileSize / 2 + 3,
        tileSize - 6,
        tileSize - 6
      );

    } else {

      // Placeholder until the photo file is added.
      ctx.fillStyle = "#f4e8d5";
      ctx.fillRect(
        -tileSize / 2,
        -tileSize / 2,
        tileSize,
        tileSize
      );

      ctx.fillStyle = "#d9728f";
      ctx.font = `${Math.round(tileSize * 0.45)}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♡", 0, 1);

    }

    // Already-opened photos get a pink or white shade.
    if (isViewed) {

      ctx.fillStyle = index % 2 === 0
        ? "rgba(236, 120, 156, 0.68)"
        : "rgba(255, 255, 255, 0.72)";

      ctx.fillRect(
        -tileSize / 2,
        -tileSize / 2,
        tileSize,
        tileSize
      );

    }

    ctx.restore();
    ctx.restore();

  });

}


let lastFrameTime = 0;

function animateBottle(timestamp) {

  if (!engine) return;

  if (timestamp - lastFrameTime >= 1000 / 60) {

    Engine.update(engine, Math.min(
      1000 / 60,
      timestamp - lastFrameTime || 16.667
    ));

    drawBottle();

    lastFrameTime = timestamp;

  }

  renderFrame = requestAnimationFrame(animateBottle);

}


/* ==========================================
   INITIALIZE BOTTLE
   ========================================== */

function initializeBottle() {

  if (bottleInitialized) return;

  if (!window.Matter) {
    console.error("Matter.js could not be loaded.");
    return;
  }

  getBottleDimensions();

  if (!bottleWidth || !bottleHeight) return;

  engine = Engine.create({
    enableSleeping: true
  });

  engine.gravity.y = 0.85;

  createBottleWalls();

  createPhotoBodies();

  setupDragging();

  bottleInitialized = true;

  animateBottle(performance.now());

}


/* ==========================================
   BOTTLE VISIBILITY
   ========================================== */

const bottleObserver = new IntersectionObserver(
  entries => {

    entries.forEach(entry => {

      if (entry.isIntersecting) {
        initializeBottle();
      }

    });

  },
  {
    threshold: 0.1
  }
);

bottleObserver.observe(
  document.getElementById("memories-section")
);


/* ==========================================
   SHAKE BOTTLE
   ========================================== */

function shakeBottle() {

  if (!engine || !bottleBodies.length) return;

  bottleBodies.forEach(body => {

    if (window.Matter.Sleeping) {
      window.Matter.Sleeping.set(body, false);
    }

    const horizontal = (Math.random() - 0.5) * 0.035;

    const vertical = -0.025 - Math.random() * 0.025;

    Body.applyForce(
      body,
      body.position,
      {
        x: horizontal,
        y: vertical
      }
    );

    Body.setAngularVelocity(
      body,
      (Math.random() - 0.5) * 0.25
    );

  });

  const bottle = document.querySelector(".bottle-container");

  bottle.classList.remove("bottle-shaking");

  // Restart a short decorative shake.
  void bottle.offsetWidth;

  bottle.classList.add("bottle-shaking");

  window.setTimeout(() => {
    bottle.classList.remove("bottle-shaking");
  }, 500);

}


shakeButton.addEventListener("click", shakeBottle);


/* ==========================================
   DEVICE MOTION SHAKE
   ========================================== */

let lastMotionShake = 0;
let motionPermissionRequested = false;

function handleDeviceMotion(event) {

  const acceleration = event.accelerationIncludingGravity;

  if (!acceleration) return;

  const magnitude = Math.sqrt(
    Math.pow(acceleration.x || 0, 2) +
    Math.pow(acceleration.y || 0, 2) +
    Math.pow(acceleration.z || 0, 2)
  );

  const now = Date.now();

  if (
    magnitude > 24 &&
    now - lastMotionShake > 1200
  ) {

    lastMotionShake = now;

    shakeBottle();

  }

}


async function enableDeviceMotion() {

  if (motionPermissionRequested) return;

  motionPermissionRequested = true;

  if (
    typeof DeviceMotionEvent !== "undefined" &&
    typeof DeviceMotionEvent.requestPermission === "function"
  ) {

    try {

      const permission = await DeviceMotionEvent.requestPermission();

      if (permission === "granted") {
        window.addEventListener(
          "devicemotion",
          handleDeviceMotion,
          { passive: true }
        );
      }

    } catch (error) {
      console.info("Motion permission was not granted.");
    }

  } else if ("DeviceMotionEvent" in window) {

    window.addEventListener(
      "devicemotion",
      handleDeviceMotion,
      { passive: true }
    );

  }

}


// Request motion permission from a user gesture.
shakeButton.addEventListener("click", enableDeviceMotion, {
  once: true
});

envelopeButton.addEventListener("click", enableDeviceMotion, {
  once: true
});


/* ==========================================
   TILE TAP DETECTION

   Matter.js calls preventDefault() on touch events,
   which stops the browser from ever sending a "click"
   on phones. Pointer events are not affected, so a
   tap is detected here: pointerdown + pointerup that
   barely moved. Dragging a tile will not open it.
   ========================================== */

let tapStart = null;

function findTileAt(x, y) {

  let best = null;
  let bestDistance = Infinity;

  bottleBodies.forEach(body => {

    const size = body.bounds.max.x - body.bounds.min.x;

    // Forgiving hit area so small tiles are easy to tap.
    const reach = size * 0.62 + 6;

    const dx = body.position.x - x;
    const dy = body.position.y - y;

    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance <= reach && distance < bestDistance) {
      best = body;
      bestDistance = distance;
    }

  });

  return best;

}

canvas.addEventListener("pointerdown", event => {

  tapStart = {
    x: event.clientX,
    y: event.clientY,
    time: performance.now(),
    id: event.pointerId
  };

});

canvas.addEventListener("pointerup", event => {

  if (!engine || !tapStart || tapStart.id !== event.pointerId) return;

  const moved = Math.hypot(
    event.clientX - tapStart.x,
    event.clientY - tapStart.y
  );

  const duration = performance.now() - tapStart.time;

  tapStart = null;

  // Treat as a tap only if the finger/mouse barely moved.
  if (moved > 12 || duration > 700) return;

  const rect = canvas.getBoundingClientRect();

  const body = findTileAt(
    event.clientX - rect.left,
    event.clientY - rect.top
  );

  if (!body) return;

  openLightbox(body.plugin.photoIndex);

});

canvas.addEventListener("pointercancel", () => {
  tapStart = null;
});


/* ==========================================
   LIGHTBOX
   ========================================== */

const lightbox = document.getElementById("lightbox");

const lightboxImage = document.getElementById("lightbox-image");

const lightboxCaption = document.getElementById("lightbox-caption");

const lightboxCounter = document.getElementById("lightbox-counter");

const lightboxClose = document.getElementById("lightbox-close");

const lightboxPrevious = document.getElementById("lightbox-prev");

const lightboxNext = document.getElementById("lightbox-next");

let currentPhotoIndex = 0;
let previousFocus = null;

let touchStartX = 0;

function openLightbox(index) {

  if (index < 0 || index >= PHOTOS.length) return;

  previousFocus = document.activeElement;

  currentPhotoIndex = index;

  updateLightbox();

  lightbox.classList.add("active");

  lightbox.setAttribute("aria-hidden", "false");

  document.body.style.overflow = "hidden";

  // Focus on the next tick: the lightbox is still visibility:hidden
  // during this exact frame, and hidden elements cannot take focus.
  window.setTimeout(() => {
    if (lightbox.classList.contains("active")) {
      lightboxClose.focus();
    }
  }, 40);

}


let lightboxRequest = 0;

function updateLightbox() {

  const baseName = PHOTOS[currentPhotoIndex];

  const photoImage = bottleImages[currentPhotoIndex];

  const caption = bottleCaptions[currentPhotoIndex] || "";

  // Guards against slow loads finishing after you swiped on.
  const requestId = ++lightboxRequest;

  lightboxImage.alt = caption
    ? caption
    : `Memory photograph ${currentPhotoIndex + 1}`;

  // The file is already loaded for the bottle tile, so show it
  // immediately instead of waiting on lazy loading.
  lightboxImage.loading = "eager";

  lightboxImage.onload = null;
  lightboxImage.onerror = null;

  if (photoImage && photoImage.dataset.resolvedSrc) {

    lightboxImage.src = photoImage.dataset.resolvedSrc;

  } else {

    lightboxImage.removeAttribute("src");

    // Thumbnail not ready yet: find the right extension now.
    const loader = new Image();

    loadImageWithFallback(
      loader,
      `assets/photos/${baseName}`,
      resolvedUrl => {

        if (requestId !== lightboxRequest) return;

        lightboxImage.src = resolvedUrl;

      }
    );

  }

  lightboxCaption.textContent = caption;

  lightboxCounter.textContent =
    `${currentPhotoIndex + 1} / ${PHOTOS.length}`;

}


function markCurrentViewed() {

  if (!lightbox.classList.contains("active")) return;

  viewedPhotos.add(currentPhotoIndex);

}


function closeLightbox() {

  markCurrentViewed();

  lightbox.classList.remove("active");

  lightbox.setAttribute("aria-hidden", "true");

  lightboxImage.removeAttribute("src");

  document.body.style.overflow = "";

  if (previousFocus && typeof previousFocus.focus === "function") {
    previousFocus.focus();
  }

  checkAllViewed();

}


function showPrevious() {

  markCurrentViewed();

  currentPhotoIndex =
    (currentPhotoIndex - 1 + PHOTOS.length) % PHOTOS.length;

  updateLightbox();

}


function showNext() {

  markCurrentViewed();

  currentPhotoIndex =
    (currentPhotoIndex + 1) % PHOTOS.length;

  updateLightbox();

}


lightboxClose.addEventListener("click", closeLightbox);

lightboxPrevious.addEventListener("click", showPrevious);

lightboxNext.addEventListener("click", showNext);


// Close when tapping the backdrop.
lightbox.addEventListener("click", event => {

  if (event.target === lightbox) {
    closeLightbox();
  }

});


// Escape and arrow keys work from anywhere while the lightbox is open.
document.addEventListener("keydown", event => {

  if (!lightbox.classList.contains("active")) return;

  if (event.key === "Escape") {
    closeLightbox();
  } else if (event.key === "ArrowLeft") {
    showPrevious();
  } else if (event.key === "ArrowRight") {
    showNext();
  }

});


// Focus trapping (Tab stays inside the lightbox).
lightbox.addEventListener("keydown", event => {

  if (event.key === "Tab") {

    const focusable = [
      lightboxClose,
      lightboxPrevious,
      lightboxNext
    ];

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {

      event.preventDefault();
      last.focus();

    } else if (!event.shiftKey && document.activeElement === last) {

      event.preventDefault();
      first.focus();

    }

  }

});


// Mobile swipe navigation.
lightbox.addEventListener("touchstart", event => {

  touchStartX = event.changedTouches[0].screenX;

}, { passive: true });


lightbox.addEventListener("touchend", event => {

  const difference =
    event.changedTouches[0].screenX - touchStartX;

  if (Math.abs(difference) < 50) return;

  if (difference > 0) {
    showPrevious();
  } else {
    showNext();
  }

}, { passive: true });


/* ==========================================
   MUSIC PLAYER
   ========================================== */

const musicPlayer = document.getElementById("music-player");

const musicToggle = document.getElementById("music-toggle");

const musicTitle = document.getElementById("music-title");

const musicArtist = document.getElementById("music-artist");

let musicPlaying = false;
let musicReady = false;
let musicType = null;

let spotifyController = null;
let youtubePlayer = null;

let youtubeReady = false;

let musicRequested = false;

const SONG_PLACEHOLDER =
  "PASTE_SPOTIFY_OR_YOUTUBE_LINK_HERE";


musicTitle.textContent = SONG_TITLE;
musicArtist.textContent = SONG_ARTIST;


/* ==========================================
   MUSIC URL DETECTION
   ========================================== */

function getMusicInformation(url) {

  if (!url || url === SONG_PLACEHOLDER) {
    return null;
  }

  try {

    const parsed = new URL(url);

    const host = parsed.hostname.toLowerCase();

    // Spotify.
    if (
      host === "open.spotify.com" ||
      host.endsWith(".spotify.com")
    ) {

      const match = parsed.pathname.match(
        /\/(track|album|playlist|episode)\/([a-zA-Z0-9]+)/
      );

      if (!match) return null;

      return {
        type: "spotify",
        uri: `spotify:${match[1]}:${match[2]}`
      };

    }

    // YouTube.
    if (
      host.includes("youtube.com") ||
      host === "youtu.be"
    ) {

      let videoId = null;

      if (host === "youtu.be") {

        videoId = parsed.pathname.slice(1);

      } else {

        videoId = parsed.searchParams.get("v");

        if (!videoId && parsed.pathname.startsWith("/embed/")) {
          videoId = parsed.pathname.split("/")[2];
        }

        if (!videoId && parsed.pathname.startsWith("/shorts/")) {
          videoId = parsed.pathname.split("/")[2];
        }

      }

      if (!videoId || !/^[\w-]{11}$/.test(videoId)) {
        return null;
      }

      return {
        type: "youtube",
        videoId
      };

    }

  } catch (error) {

    return null;

  }

  return null;

}


const musicInformation = getMusicInformation(SONG_URL);

if (musicInformation) {

  musicType = musicInformation.type;

} else {

  console.info(
    "Birthday music: Add a valid Spotify or YouTube link to SONG_URL in index.html."
  );

}


/* ==========================================
   MUSIC UI STATE
   ========================================== */

function setMusicPlaying(playing) {

  musicPlaying = playing;

  musicPlayer.classList.toggle("playing", playing);

  musicToggle.setAttribute(
    "aria-label",
    playing ? "Pause music" : "Play music"
  );

  musicToggle.setAttribute(
    "aria-pressed",
    String(playing)
  );

}


/* ==========================================
   SPOTIFY INITIALIZATION

   Spotify previews may play only 30 seconds
   unless the viewer is logged in to Spotify.
   YouTube is more reliable for full songs.
   ========================================== */

function initializeSpotify() {

  if (
    !musicInformation ||
    musicInformation.type !== "spotify" ||
    !window.SpotifyIframeApi
  ) {
    return;
  }

  window.SpotifyIframeApi.createController(
    document.getElementById("music-embed"),
    {
      uri: musicInformation.uri,
      width: "1",
      height: "1"
    },
    controller => {

      spotifyController = controller;

      musicReady = true;

      controller.addListener(
        "playback_update",
        event => {

          const isPlaying = event.data.isPaused === false;

          setMusicPlaying(isPlaying);

        }
      );

      if (musicRequested) {
        playMusic();
      }

    }
  );

}


/* ==========================================
   SPOTIFY API CALLBACK
   ========================================== */

window.onSpotifyIframeApiReady = function(api) {

  window.SpotifyIframeApi = api;

  initializeSpotify();

};


/* ==========================================
   YOUTUBE INITIALIZATION
   ========================================== */

window.onYouTubeIframeAPIReady = function() {

  if (
    !musicInformation ||
    musicInformation.type !== "youtube"
  ) {
    return;
  }

  youtubePlayer = new YT.Player(
    document.getElementById("music-embed"),
    {
      width: "1",
      height: "1",

      videoId: musicInformation.videoId,

      playerVars: {
        autoplay: 0,
        controls: 0,
        playsinline: 1,
        rel: 0
      },

      events: {

        onReady: () => {

          youtubeReady = true;

          musicReady = true;

          if (musicRequested) {
            playMusic();
          }

        },

        onStateChange: event => {

          if (event.data === YT.PlayerState.PLAYING) {
            setMusicPlaying(true);
          }

          if (
            event.data === YT.PlayerState.PAUSED ||
            event.data === YT.PlayerState.ENDED
          ) {
            setMusicPlaying(false);
          }

        },

        onError: () => {

          setMusicPlaying(false);

          console.warn("The YouTube music player encountered an error.");

        }

      }

    }
  );

};


/* ==========================================
   PLAY AND PAUSE
   ========================================== */

function playMusic() {

  if (!musicInformation) return;

  musicRequested = true;

  if (!musicReady) return;

  try {

    if (musicType === "spotify" && spotifyController) {

      spotifyController.play();

      return;

    }

    if (musicType === "youtube" && youtubePlayer) {

      youtubePlayer.playVideo();

      return;

    }

  } catch (error) {

    console.info("Music playback could not start yet.");

    setMusicPlaying(false);

  }

}


function pauseMusic() {

  musicRequested = false;

  try {

    if (musicType === "spotify" && spotifyController) {

      spotifyController.pause();

    }

    if (musicType === "youtube" && youtubePlayer) {

      youtubePlayer.pauseVideo();

    }

  } catch (error) {

    console.info("Music pause could not be completed.");

  }

  setMusicPlaying(false);

}


function startMusic() {

  if (!musicInformation) return;

  musicRequested = true;

  playMusic();

}


musicToggle.addEventListener("click", () => {

  if (!musicInformation) {

    console.info(
      "Please add a Spotify or YouTube link in SONG_URL."
    );

    return;

  }

  if (musicPlaying) {

    pauseMusic();

  } else {

    startMusic();

  }

});


/* ==========================================
   INITIAL MUSIC API SETUP
   ========================================== */

if (musicInformation?.type === "spotify") {

  // The Spotify API callback initializes the player.

  if (window.SpotifyIframeApi) {
    initializeSpotify();
  }

}


/* ==========================================
   RESIZE HANDLING
   ========================================== */

let resizeTimeout = null;

window.addEventListener("resize", () => {

  window.clearTimeout(resizeTimeout);

  resizeTimeout = window.setTimeout(() => {

    if (!bottleInitialized) return;

    // Phones fire resize when the address bar hides while scrolling.
    // Only rebuild when the width really changed.
    if (Math.abs(canvas.getBoundingClientRect().width - bottleWidth) < 2) {
      return;
    }

    // Rebuild the physics world to match the new canvas size.
    cancelAnimationFrame(renderFrame);

    Composite.clear(engine.world, false);

    Engine.clear(engine);

    engine = Engine.create();

    engine.gravity.y = 0.85;

    getBottleDimensions();

    createBottleWalls();

    createPhotoBodies();

    setupDragging();

    animateBottle(performance.now());

  }, 200);

});


/* ==========================================
   CLEANUP
   ========================================== */

window.addEventListener("pagehide", () => {

  if (renderFrame) {
    cancelAnimationFrame(renderFrame);
  }

  if (engine) {
    Engine.clear(engine);
  }

});


// Prepare all image references.
preparePhotos();


/* ==========================================
   BOUQUET REVEAL (PLY VIEWER)

   Files you add yourself:
   - assets/models/bouquet.ply
   - assets/images/qr.png  (transparent PNG)
   ========================================== */

const BOUQUET_PATH = "assets/models/bouquet.ply";

const THREE_SCRIPTS = [
  "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
  "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/PLYLoader.js",
  "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/TrackballControls.js"
];

const bouquetOverlay = document.getElementById("bouquet-overlay");
const bouquetStage = document.getElementById("bouquet-stage");
const bouquetStatus = document.getElementById("bouquet-status");
const bouquetClose = document.getElementById("bouquet-close");
const bouquetReopen = document.getElementById("bouquet-reopen");
const bouquetQr = document.getElementById("bouquet-qr");

let bouquetUnlocked = false;
let bouquetStarted = false;
let bouquetRenderer = null;
let bouquetObject = null;

if (bouquetQr) {
  bouquetQr.addEventListener("error", () => {
    bouquetQr.style.display = "none";
  });
}

function loadScriptsInOrder(urls) {

  return urls.reduce(
    (chain, url) => chain.then(() => new Promise((resolve, reject) => {

      const script = document.createElement("script");

      script.src = url;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Failed: " + url));

      document.head.appendChild(script);

    })),
    Promise.resolve()
  );

}

function checkAllViewed() {

  if (bouquetUnlocked) return;

  if (viewedPhotos.size < PHOTOS.length) return;

  bouquetUnlocked = true;

  window.setTimeout(showBouquet, 700);

}

function showBouquet() {

  bouquetOverlay.classList.add("active");
  bouquetOverlay.setAttribute("aria-hidden", "false");
  bouquetReopen.classList.remove("visible");

  if (!bouquetStarted) {
    bouquetStarted = true;
    startBouquetViewer();
  }

}

function hideBouquet() {

  bouquetOverlay.classList.remove("active");
  bouquetOverlay.setAttribute("aria-hidden", "true");
  bouquetReopen.classList.add("visible");

}

bouquetClose.addEventListener("click", hideBouquet);
bouquetReopen.addEventListener("click", showBouquet);

function startBouquetViewer() {

  bouquetStatus.textContent = "loading your bouquet…";

  loadScriptsInOrder(THREE_SCRIPTS)
    .then(() => {

      const THREE = window.THREE;

      const scene = new THREE.Scene();

      const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);

      bouquetRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true
      });

      bouquetRenderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, 2)
      );

      bouquetStage.appendChild(bouquetRenderer.domElement);

      scene.add(new THREE.AmbientLight(0xffffff, 0.9));

      const keyLight = new THREE.DirectionalLight(0xffffff, 0.8);
      keyLight.position.set(2, 3, 4);
      scene.add(keyLight);

      // Trackball controls: spin in any direction (no pole lock),
      // pinch / scroll to zoom, two-finger or right-drag to pan.
      const controls = new THREE.TrackballControls(
        camera,
        bouquetRenderer.domElement
      );

      controls.rotateSpeed = 3.2;
      controls.zoomSpeed = 1.2;
      controls.panSpeed = 0.8;
      controls.staticMoving = false;
      controls.dynamicDampingFactor = 0.12;

      let autoSpin = !REDUCED_MOTION;

      controls.addEventListener("start", () => {
        autoSpin = false;
      });

      function resize() {

        const width = bouquetStage.clientWidth;
        const height = bouquetStage.clientHeight;

        if (!width || !height) return;

        bouquetRenderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        controls.handleResize();

      }

      window.addEventListener("resize", resize);

      resize();

      new THREE.PLYLoader().load(
        BOUQUET_PATH,
        geometry => {

          geometry.computeBoundingBox();

          const box = geometry.boundingBox;
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();

          box.getCenter(center);
          box.getSize(size);

          geometry.translate(-center.x, -center.y, -center.z);

          const hasColors = !!geometry.getAttribute("color");
          let object;

          if (geometry.index) {

            if (!geometry.getAttribute("normal")) {
              geometry.computeVertexNormals();
            }

            object = new THREE.Mesh(
              geometry,
              new THREE.MeshStandardMaterial({
                vertexColors: hasColors,
                color: hasColors ? 0xffffff : 0xe58da6,
                roughness: 0.7,
                side: THREE.DoubleSide
              })
            );

          } else {

            object = new THREE.Points(
              geometry,
              new THREE.PointsMaterial({
                size: Math.max(size.x, size.y, size.z) / 250,
                vertexColors: hasColors,
                color: hasColors ? 0xffffff : 0xe58da6
              })
            );

          }

          // Many scans are exported Z-up; uncomment if upside down:
          // object.rotation.x = -Math.PI / 2;

          scene.add(object);

          const radius = Math.max(size.x, size.y, size.z) || 1;

          camera.position.set(0, radius * 0.3, radius * 2.1);
          camera.near = radius / 100;
          camera.far = radius * 20;
          camera.updateProjectionMatrix();

          controls.minDistance = radius * 0.3;
          controls.maxDistance = radius * 6;

          bouquetObject = object;

          controls.update();

          bouquetStatus.textContent = "";

        },
        undefined,
        () => {
          bouquetStatus.textContent =
            "add your bouquet.ply to assets/models/ ✿";
        }
      );

      (function loop() {

        requestAnimationFrame(loop);

        if (!bouquetOverlay.classList.contains("active")) return;

        if (autoSpin && bouquetObject) {
          bouquetObject.rotation.y += 0.006;
        }

        controls.update();
        bouquetRenderer.render(scene, camera);

      })();

    })
    .catch(() => {
      bouquetStatus.textContent =
        "the bouquet viewer could not load (check your internet connection)";
    });

}
