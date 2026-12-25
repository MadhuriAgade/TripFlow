/* =========================================================
   TripFlow Frontend Form Validation & Controls
   Client-side validation demonstration only (no backend connected)
   ========================================================= */

/* ---------------------------------------------------------
   Helper Functions for Field & Form Messages
   --------------------------------------------------------- */
function showFieldError(inputElement, errorElement, message) {
  inputElement.classList.remove("input-success");
  inputElement.classList.add("input-error");
  errorElement.textContent = message;
}

function clearFieldError(inputElement, errorElement, markSuccess) {
  inputElement.classList.remove("input-error");
  if (markSuccess) {
    inputElement.classList.add("input-success");
  } else {
    inputElement.classList.remove("input-success");
  }
  errorElement.textContent = "";
}

function showFormStatus(statusElement, type, message) {
  statusElement.className = "form-status";
  if (type === "error") {
    statusElement.classList.add("status-error");
  } else if (type === "success") {
    statusElement.classList.add("status-success");
  }
  statusElement.textContent = message;
}

function clearFormStatus(statusElement) {
  statusElement.className = "form-status";
  statusElement.textContent = "";
}

// Validates a 10-digit numeric phone number
function isValidPhone(phoneValue) {
  const phonePattern = /^[0-9]{10}$/;
  return phonePattern.test(phoneValue);
}

// Attaches Show/Hide toggle behavior to a password input and button
function setupPasswordToggle(inputElement, toggleButton, showLabel, hideLabel) {
  if (!inputElement || !toggleButton) {
    return;
  }

  toggleButton.addEventListener("click", function () {
    const isPasswordHidden = inputElement.type === "password";
    inputElement.type = isPasswordHidden ? "text" : "password";
    toggleButton.textContent = isPasswordHidden ? "Hide" : "Show";
    toggleButton.setAttribute("aria-pressed", String(isPasswordHidden));
    toggleButton.setAttribute(
      "aria-label",
      isPasswordHidden ? hideLabel : showLabel
    );
  });
}

/* ---------------------------------------------------------
   Login Page Validation & Show/Hide Password
   --------------------------------------------------------- */
const loginForm = document.getElementById("loginForm");

if (loginForm) {
  const phoneInput = document.getElementById("loginPhone");
  const passwordInput = document.getElementById("loginPassword");
  const togglePasswordBtn = document.getElementById("toggleLoginPassword");
  const phoneError = document.getElementById("loginPhoneError");
  const passwordError = document.getElementById("loginPasswordError");
  const loginStatus = document.getElementById("loginStatus");
  const registerLinkBlock = document.getElementById("registerLinkBlock");
  const adminLoginHint = document.getElementById("adminLoginHint");
  const accountTypeRadios = loginForm.querySelectorAll('input[name="accountType"]');

  function syncLoginModeHint() {
    const checked = loginForm.querySelector('input[name="accountType"]:checked');
    const isAdminMode = Boolean(checked && checked.value === "admin");
    if (registerLinkBlock) {
      registerLinkBlock.hidden = isAdminMode;
    }
    if (adminLoginHint) {
      adminLoginHint.hidden = !isAdminMode;
    }
  }

  accountTypeRadios.forEach(function (radio) {
    radio.addEventListener("change", function () {
      syncLoginModeHint();
      clearFormStatus(loginStatus);
    });
  });
  syncLoginModeHint();

  setupPasswordToggle(
    passwordInput,
    togglePasswordBtn,
    "Show password",
    "Hide password"
  );

  // Clear field errors as the user edits input
  phoneInput.addEventListener("input", function () {
    clearFieldError(phoneInput, phoneError, false);
    clearFormStatus(loginStatus);
  });

  passwordInput.addEventListener("input", function () {
    clearFieldError(passwordInput, passwordError, false);
    clearFormStatus(loginStatus);
  });

  // Validate form on submit and authenticate via FastAPI backend
  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearFormStatus(loginStatus);

    const phoneValue = phoneInput.value.trim();
    const passwordValue = passwordInput.value;
    const selectedTypeInput = loginForm.querySelector(
      'input[name="accountType"]:checked'
    );
    const accountType = selectedTypeInput ? selectedTypeInput.value : "user";
    let isValid = true;

    // 1. Validate Phone Number
    if (phoneValue === "") {
      showFieldError(phoneInput, phoneError, "Phone number is required.");
      isValid = false;
    } else if (!isValidPhone(phoneValue)) {
      showFieldError(
        phoneInput,
        phoneError,
        "Please enter a valid 10-digit phone number."
      );
      isValid = false;
    } else {
      clearFieldError(phoneInput, phoneError, true);
    }

    // 2. Validate Password
    if (passwordValue.trim() === "") {
      showFieldError(passwordInput, passwordError, "Password is required.");
      isValid = false;
    } else {
      clearFieldError(passwordInput, passwordError, true);
    }

    if (!isValid) {
      showFormStatus(
        loginStatus,
        "error",
        "Please fix the highlighted errors before continuing."
      );
      return;
    }

    const submitBtn = loginForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Logging in...";
    }

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          phone: phoneValue,
          password: passwordValue,
          account_type: accountType,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        showFormStatus(
          loginStatus,
          "error",
          "Backend server is unavailable. Start the FastAPI server to log in."
        );
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        showFormStatus(
          loginStatus,
          "error",
          data.detail || "Invalid phone number or password."
        );
        return;
      }

      showFormStatus(
        loginStatus,
        "success",
        data.message || "Login successful. Redirecting..."
      );
      let targetPage = "dashboard.html";
      if (data.role === "admin") {
        targetPage = "admin.html";
      } else {
        const queuedPlaces = loadRawStoredSelectedPlaceIds();
        targetPage =
          queuedPlaces.length > 0
            ? "planner.html"
            : data.redirect_url || "dashboard.html";
      }
      window.location.href = targetPage;
    } catch (error) {
      showFormStatus(
        loginStatus,
        "error",
        "Unable to connect to the backend server. Please make sure FastAPI is running."
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Login";
      }
    }
  });
}

/* ---------------------------------------------------------
   Registration Page Validation & Show/Hide Passwords
   --------------------------------------------------------- */
const registerForm = document.getElementById("registerForm");

if (registerForm) {
  const nameInput = document.getElementById("registerName");
  const phoneInput = document.getElementById("registerPhone");
  const passwordInput = document.getElementById("registerPassword");
  const confirmPasswordInput = document.getElementById("registerConfirmPassword");
  const togglePasswordBtn = document.getElementById("toggleRegisterPassword");
  const toggleConfirmPasswordBtn = document.getElementById(
    "toggleRegisterConfirmPassword"
  );

  const nameError = document.getElementById("registerNameError");
  const phoneError = document.getElementById("registerPhoneError");
  const passwordError = document.getElementById("registerPasswordError");
  const confirmPasswordError = document.getElementById(
    "registerConfirmPasswordError"
  );
  const registerStatus = document.getElementById("registerStatus");

  setupPasswordToggle(
    passwordInput,
    togglePasswordBtn,
    "Show password",
    "Hide password"
  );
  setupPasswordToggle(
    confirmPasswordInput,
    toggleConfirmPasswordBtn,
    "Show confirm password",
    "Hide confirm password"
  );

  // Clear field errors as the user edits inputs
  const registerFields = [
    { input: nameInput, error: nameError },
    { input: phoneInput, error: phoneError },
    { input: passwordInput, error: passwordError },
    { input: confirmPasswordInput, error: confirmPasswordError },
  ];

  registerFields.forEach(function (field) {
    field.input.addEventListener("input", function () {
      clearFieldError(field.input, field.error, false);
      if (field.input === passwordInput) {
        clearFieldError(confirmPasswordInput, confirmPasswordError, false);
      }
      clearFormStatus(registerStatus);
    });
  });

  // Validate registration form on submit and register via FastAPI backend
  registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearFormStatus(registerStatus);

    const nameValue = nameInput.value.trim();
    const phoneValue = phoneInput.value.trim();
    const passwordValue = passwordInput.value;
    const confirmPasswordValue = confirmPasswordInput.value;
    let isValid = true;

    // 1. Validate Full Name
    if (nameValue === "") {
      showFieldError(nameInput, nameError, "Full name is required.");
      isValid = false;
    } else if (nameValue.length < 2) {
      showFieldError(
        nameInput,
        nameError,
        "Full name must be at least 2 characters."
      );
      isValid = false;
    } else {
      clearFieldError(nameInput, nameError, true);
    }

    // 2. Validate Phone Number
    if (phoneValue === "") {
      showFieldError(phoneInput, phoneError, "Phone number is required.");
      isValid = false;
    } else if (!isValidPhone(phoneValue)) {
      showFieldError(
        phoneInput,
        phoneError,
        "Please enter a valid 10-digit phone number."
      );
      isValid = false;
    } else {
      clearFieldError(phoneInput, phoneError, true);
    }

    // 3. Validate Password
    if (passwordValue.trim() === "") {
      showFieldError(passwordInput, passwordError, "Password is required.");
      isValid = false;
    } else if (passwordValue.length < 6) {
      showFieldError(
        passwordInput,
        passwordError,
        "Password must be at least 6 characters long."
      );
      isValid = false;
    } else {
      clearFieldError(passwordInput, passwordError, true);
    }

    // 4. Validate Confirm Password
    if (confirmPasswordValue.trim() === "") {
      showFieldError(
        confirmPasswordInput,
        confirmPasswordError,
        "Please confirm your password."
      );
      isValid = false;
    } else if (confirmPasswordValue !== passwordValue) {
      showFieldError(
        confirmPasswordInput,
        confirmPasswordError,
        "Passwords do not match."
      );
      isValid = false;
    } else {
      clearFieldError(confirmPasswordInput, confirmPasswordError, true);
    }

    if (!isValid) {
      showFormStatus(
        registerStatus,
        "error",
        "Please fix the highlighted errors before continuing."
      );
      return;
    }

    const submitBtn = registerForm.querySelector('button[type="submit"]');
    let isRedirecting = false;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Creating Account...";
    }

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: nameValue,
          phone: phoneValue,
          password: passwordValue,
          confirm_password: confirmPasswordValue,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        showFormStatus(
          registerStatus,
          "error",
          "Backend server is unavailable. Start the FastAPI server to create an account."
        );
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          showFieldError(
            phoneInput,
            phoneError,
            data.detail || "This phone number is already registered."
          );
        }
        showFormStatus(
          registerStatus,
          "error",
          data.detail || "Registration failed. Please check your details."
        );
        return;
      }

      isRedirecting = true;
      showFormStatus(
        registerStatus,
        "success",
        (data.message || "Registration successful.") + " Redirecting to login..."
      );
      registerForm.reset();
      registerFields.forEach(function (field) {
        clearFieldError(field.input, field.error, false);
      });
      setTimeout(function () {
        window.location.href = "login.html";
      }, 1000);
    } catch (error) {
      showFormStatus(
        registerStatus,
        "error",
        "Unable to connect to the backend server. Please make sure FastAPI is running."
      );
    } finally {
      if (!isRedirecting && submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Create Account";
      }
    }
  });
}

/* ---------------------------------------------------------
   Shared Destination Catalogue & Selection Persistence
   Used by both explore.html and planner.html
   --------------------------------------------------------- */
const SELECTED_PLACES_STORAGE_KEY = "tripflow_selected_place_ids";
const SAVED_TRIP_SESSION_KEY = "tripflow_saved_trip_state";

// Mirrors backend/settings.json recommended_trip (configurable later via Admin)
const DEFAULT_RECOMMENDED_TRIP = {
  id: "manache-5-ganpati",
  title: "Manache 5 Ganpati Darshan",
  subtitle:
    "Traditional Pune pilgrimage covering the five revered Manache Ganpati temples in order.",
  placeNames: [
    "Kasba Ganpati",
    "Tambdi Jogeshwari Ganpati",
    "Guruji Talim Ganpati",
    "Tulshibaug Ganpati",
    "Kesariwada Ganpati",
  ],
};

// Unified destination catalogue matching database/seed_places.sql (PLACE entity)
const TRIPFLOW_CATALOG = [
  // A. Manache 5 Ganpati, Pune (Traditional Order 1-5)
  {
    id: "kasba-ganpati",
    name: "Kasba Ganpati",
    category: "Religious",
    city: "Pune",
    address: "159, Kasba Peth, Pune, Maharashtra 411011, India",
    image: "assets/images/destinations/kasba-ganpati.jpg",
    alt: "Entrance and courtyard of Kasba Ganpati Temple in Pune",
    description:
      "First among Pune's revered Manache 5 Ganpati temples and the Gramdaivat (presiding deity) of Pune.",
    lat: 18.5196,
    lng: 73.8568,
  },
  {
    id: "tambdi-jogeshwari-ganpati",
    name: "Tambdi Jogeshwari Ganpati",
    category: "Religious",
    city: "Pune",
    address: "33, Budhwar Peth, Pune, Maharashtra 411002, India",
    image: "assets/images/destinations/tambdi-jogeshwari-ganpati.jpg",
    alt: "Carved stone temple complex of Tambdi Jogeshwari Ganpati in Pune",
    description:
      "Second of the Manache 5 Ganpati temples in Pune, located near the historic Tambdi Jogeshwari shrine.",
    lat: 18.5174,
    lng: 73.8565,
  },
  {
    id: "guruji-talim-ganpati",
    name: "Guruji Talim Ganpati",
    category: "Religious",
    city: "Pune",
    address: "Laxmi Road, Tulshibaug, Budhwar Peth, Pune, Maharashtra 411002, India",
    image: "assets/images/destinations/guruji-talim-ganpati.jpg",
    alt: "Guruji Talim Ganpati Temple in Pune",
    description:
      "Third of Pune's Manache 5 Ganpati temples, famous as a historic symbol of community unity.",
    lat: 18.5159,
    lng: 73.8577,
  },
  {
    id: "tulshibaug-ganpati",
    name: "Tulshibaug Ganpati",
    category: "Religious",
    city: "Pune",
    address: "Tulshibaug Market, Budhwar Peth, Pune, Maharashtra 411002, India",
    image: "assets/images/destinations/tulshibaug-ganpati.jpg",
    alt: "Tulshibaug Ganpati shrine in Pune",
    description:
      "Fourth of the Manache 5 Ganpati temples, situated in the bustling heart of Pune's Tulshibaug market.",
    lat: 18.5143,
    lng: 73.8572,
  },
  {
    id: "kesariwada-ganpati",
    name: "Kesariwada Ganpati",
    category: "Religious",
    city: "Pune",
    address: "568, Narayan Peth, Kelkar Road, Pune, Maharashtra 411030, India",
    image: "assets/images/destinations/kesariwada-ganpati.jpg",
    alt: "Historic Kesariwada courtyard in Narayan Peth, Pune",
    description:
      "Fifth of Pune's Manache 5 Ganpati temples, historically hosted at Lokmanya Tilak's Kesariwada.",
    lat: 18.5149,
    lng: 73.8492,
  },

  // B. Other Popular Pune Destinations
  {
    id: "dagdusheth-ganpati",
    name: "Shrimant Dagdusheth Halwai Ganpati",
    category: "Religious",
    city: "Pune",
    address: "250, Chhatrapati Shivaji Maharaj Road, Budhwar Peth, Pune, Maharashtra 411002, India",
    image: "assets/images/destinations/dagdusheth-ganpati.jpg",
    alt: "Shrimant Dagdusheth Halwai Ganpati Temple in Pune",
    description:
      "Iconic Lord Ganesha temple in central Pune visited by devotees throughout the year.",
    lat: 18.5165,
    lng: 73.856,
  },
  {
    id: "shaniwar-wada",
    name: "Shaniwar Wada",
    category: "Tourist",
    city: "Pune",
    address: "Shaniwar Peth, Pune, Maharashtra 411030, India",
    image: "assets/images/destinations/shaniwar-wada.jpg",
    alt: "Front gate facade of Shaniwar Wada in Pune",
    description:
      "Historic 18th-century fortification and former seat of the Peshwas in the center of Pune.",
    lat: 18.5195,
    lng: 73.8553,
  },
  {
    id: "aga-khan-palace",
    name: "Aga Khan Palace",
    category: "Tourist",
    city: "Pune",
    address: "Nagar Road, Kalyani Nagar, Pune, Maharashtra 411006, India",
    image: "assets/images/destinations/aga-khan-palace.jpg",
    alt: "Aga Khan Palace monument and gardens in Pune",
    description:
      "Heritage palace and national memorial surrounded by landscaped gardens in Pune.",
    lat: 18.5525,
    lng: 73.9015,
  },
  {
    id: "sinhagad-fort",
    name: "Sinhagad Fort",
    category: "Tourist",
    city: "Pune",
    address: "Sinhagad Ghat Road, Thoptewadi, Pune, Maharashtra 411025, India",
    image: "assets/images/destinations/sinhagad-fort.jpg",
    alt: "Sahyadri hill fortress walls of Sinhagad Fort near Pune",
    description:
      "Renowned Sahyadri hill fortress southwest of Pune offering panoramic views and Maratha heritage.",
    lat: 18.3663,
    lng: 73.7559,
  },
  {
    id: "saras-baug",
    name: "Saras Baug",
    category: "Tourist",
    city: "Pune",
    address: "2170, Sadashiv Peth, Pune, Maharashtra 411030, India",
    image: "assets/images/destinations/saras-baug.jpg",
    alt: "Saras Baug garden and Talyatla Ganpati temple in Pune",
    description:
      "Popular city garden landmark in Pune built around a scenic lake and Talyatla Ganpati temple.",
    lat: 18.5011,
    lng: 73.853,
  },
  {
    id: "parvati-hill",
    name: "Parvati Hill",
    category: "Tourist",
    city: "Pune",
    address: "Parvati Paytha, Pune, Maharashtra 411009, India",
    image: "assets/images/destinations/parvati-hill.jpg",
    alt: "Parvati Hill historic temple complex overlooking Pune",
    description:
      "Scenic hilltop viewpoint in Pune featuring historic Peshwa-era temples and a museum.",
    lat: 18.4979,
    lng: 73.8469,
  },
  {
    id: "chaturshringi-temple",
    name: "Chaturshringi Temple",
    category: "Religious",
    city: "Pune",
    address: "Senapati Bapat Road, Gokhalenagar, Pune, Maharashtra 411016, India",
    image: "assets/images/destinations/chaturshringi-temple.jpg",
    alt: "Entrance gates of Chaturshringi Temple in Pune",
    description:
      "Revered hillside Hindu temple on Senapati Bapat Road overlooking Pune.",
    lat: 18.5326,
    lng: 73.8295,
  },
  {
    id: "pataleshwar-cave-temple",
    name: "Pataleshwar Cave Temple",
    category: "Religious",
    city: "Pune",
    address: "Jangali Maharaj Road, Shivajinagar, Pune, Maharashtra 411005, India",
    image: "assets/images/destinations/pataleshwar-cave-temple.jpg",
    alt: "Rock-cut pillars of Pataleshwar Cave Temple in Pune",
    description:
      "Ancient 8th-century rock-cut Lord Shiva cave temple located in Shivajinagar, Pune.",
    lat: 18.527,
    lng: 73.8448,
  },

  // C. Other Maharashtra Destinations (preserving existing IDs & homepage links)
  {
    id: "shirdi-temple",
    name: "Shirdi Sai Baba Temple",
    category: "Religious",
    city: "Ahilyanagar",
    address: "Shirdi, Ahilyanagar, Maharashtra 423109, India",
    image: "assets/images/shirdi-temple.jpg",
    alt: "Golden spire and stone walls of Sri Sai Baba Temple in Shirdi, Maharashtra",
    description:
      "Revered spiritual destination in Maharashtra visited by pilgrims planning multi-stop regional journeys.",
    lat: 19.7645,
    lng: 74.4762,
  },
  {
    id: "trimbakeshwar-temple",
    name: "Trimbakeshwar Temple",
    category: "Religious",
    city: "Nashik",
    address: "Trimbak, Nashik, Maharashtra 422212, India",
    image: "assets/images/destinations/trimbakeshwar-temple.jpg",
    alt: "Trimbakeshwar Shiva Jyotirlinga Temple near Nashik",
    description:
      "Ancient Jyotirlinga temple located near the origin of the Godavari river.",
    lat: 19.9322,
    lng: 73.5308,
  },
  {
    id: "ajanta-caves",
    name: "Ajanta Caves",
    category: "Tourist",
    city: "Chhatrapati Sambhajinagar",
    address: "Ajanta, Chhatrapati Sambhajinagar, Maharashtra 431117, India",
    image: "assets/images/ajanta-caves.jpg",
    alt: "Rock-cut Buddhist caves carved into the cliff at Ajanta Caves, Maharashtra",
    description:
      "Ancient rock-cut Buddhist cave monuments in Maharashtra, famous for centuries-old carvings and murals.",
    lat: 20.5519,
    lng: 75.7033,
  },
  {
    id: "ellora-caves",
    name: "Ellora Caves",
    category: "Tourist",
    city: "Chhatrapati Sambhajinagar",
    address: "Ellora, Chhatrapati Sambhajinagar, Maharashtra 431102, India",
    image: "assets/images/ellora-caves.jpg",
    alt: "Intricate stone frieze carvings at Cave 16 Kailasa Temple in Ellora Caves, Maharashtra",
    description:
      "UNESCO World Heritage rock-cut temple complex celebrated for the monolithic Kailasa Temple architecture.",
    lat: 20.0268,
    lng: 75.1771,
  },
  {
    id: "mahabaleshwar",
    name: "Mahabaleshwar",
    category: "Tourist",
    city: "Satara",
    address: "Mahabaleshwar, Satara, Maharashtra 412806, India",
    image: "assets/images/mahabaleshwar.jpg",
    alt: "Scenic valley and hills of Mahabaleshwar in the Western Ghats, Maharashtra",
    description:
      "Scenic hill station in the Western Ghats known for panoramic valley viewpoints and accessible sightseeing points.",
    lat: 17.9307,
    lng: 73.6477,
  },
  {
    id: "lonavala",
    name: "Lonavala",
    category: "Tourist",
    city: "Lonavala",
    address: "Lonavala, Maharashtra 410401, India",
    image: "assets/images/destinations/lonavala.jpg",
    alt: "Green valley landscape in Lonavala, Maharashtra",
    description:
      "Popular Sahyadri hill station between Pune and Mumbai known for waterfalls, valleys, and viewpoints.",
    lat: 18.7557,
    lng: 73.4091,
  },
  {
    id: "raigad-fort",
    name: "Raigad Fort",
    category: "Tourist",
    city: "Raigad",
    address: "Raigad, Mahad, Maharashtra 402305, India",
    image: "assets/images/hero-raigad-fort.jpg",
    alt: "Nagarkhana gateway at Raigad Fort in Maharashtra",
    description:
      "Historic hill fort in the Sahyadri range, once the capital of the Maratha Empire.",
    lat: 18.2347,
    lng: 73.4464,
  },
  {
    id: "pandharpur-temple",
    name: "Pandharpur Vitthal Temple",
    category: "Religious",
    city: "Solapur",
    address: "Pandharpur, Solapur, Maharashtra 413304, India",
    image: "assets/images/destinations/pandharpur-temple.jpg",
    alt: "Pandharpur Vitthal Temple complex in Maharashtra",
    description:
      "Major spiritual pilgrimage center dedicated to Lord Vitthal on the Bhima river.",
    lat: 17.6795,
    lng: 75.3316,
  },
  {
    id: "gateway-of-india",
    name: "Gateway of India",
    category: "Tourist",
    city: "Mumbai",
    address: "Apollo Bandar, Colaba, Mumbai, Maharashtra 400001, India",
    image: "assets/images/gateway-of-india.jpg",
    alt: "Gateway of India monument in Mumbai, Maharashtra",
    description:
      "Iconic waterfront arch monument overlooking the Arabian Sea in South Mumbai.",
    lat: 18.922,
    lng: 72.8347,
  },
  {
    id: "bhimashankar-temple",
    name: "Bhimashankar Temple",
    category: "Religious",
    city: "Khed",
    address: "Bhimashankar, Khed, Maharashtra 410509, India",
    image: "assets/images/destinations/bhimashankar-temple.jpg",
    alt: "Bhimashankar Jyotirlinga Temple in the Western Ghats",
    description:
      "Sacred Jyotirlinga shrine surrounded by the forested hills of the Sahyadri range.",
    lat: 19.0721,
    lng: 73.5356,
  },
  {
    id: "siddhivinayak-temple",
    name: "Siddhivinayak Temple",
    category: "Religious",
    city: "Mumbai",
    address: "Prabhadevi, Mumbai, Maharashtra 400028, India",
    image: "assets/images/destinations/siddhivinayak-temple.jpg",
    alt: "Shree Siddhivinayak Temple in Prabhadevi, Mumbai",
    description:
      "Prominent Lord Ganesha temple in Mumbai visited by devotees year-round.",
    lat: 19.0169,
    lng: 72.8304,
  },

  // D. All-India Destinations (Starter Catalogue)
  {
    id: "taj-mahal",
    name: "Taj Mahal",
    category: "Tourist",
    city: "Agra, Uttar Pradesh",
    address: "Dharmapuri, Forest Colony, Tajganj, Agra, Uttar Pradesh 282001, India",
    image: "assets/images/destinations/taj-mahal.jpg",
    alt: "Taj Mahal ivory-white marble mausoleum in Agra",
    description:
      "UNESCO World Heritage ivory-white marble mausoleum on the Yamuna river in Agra.",
    lat: 27.1751,
    lng: 78.0421,
  },
  {
    id: "golden-temple",
    name: "Golden Temple",
    category: "Religious",
    city: "Amritsar, Punjab",
    address: "Atta Mandi, Katra Ahluwalia, Amritsar, Punjab 143006, India",
    image: "assets/images/destinations/golden-temple.jpg",
    alt: "Sri Harmandir Sahib Golden Temple in Amritsar",
    description:
      "Sri Harmandir Sahib in Amritsar, the holiest spiritual gurdwara of Sikhism.",
    lat: 31.62,
    lng: 74.8765,
  },
  {
    id: "kashi-vishwanath-temple",
    name: "Kashi Vishwanath Temple",
    category: "Religious",
    city: "Varanasi, Uttar Pradesh",
    address: "Lahori Tola, Varanasi, Uttar Pradesh 221001, India",
    image: "assets/images/destinations/kashi-vishwanath-temple.jpg",
    alt: "Kashi Vishwanath Temple spires in Varanasi",
    description:
      "Famous Jyotirlinga temple dedicated to Lord Shiva on the western bank of the Ganga.",
    lat: 25.3109,
    lng: 83.0107,
  },
  {
    id: "hawa-mahal",
    name: "Hawa Mahal",
    category: "Tourist",
    city: "Jaipur, Rajasthan",
    address: "Hawa Mahal Rd, Badi Choupad, Jaipur, Rajasthan 302002, India",
    image: "assets/images/destinations/hawa-mahal.jpg",
    alt: "Pink sandstone facade of Hawa Mahal in Jaipur",
    description:
      "Iconic pink sandstone palace in Jaipur celebrated for its intricate lattice windows.",
    lat: 26.9239,
    lng: 75.8267,
  },
  {
    id: "tirupati-balaji-temple",
    name: "Tirupati Balaji Temple",
    category: "Religious",
    city: "Tirupati, Andhra Pradesh",
    address: "Tirumala, Tirupati, Andhra Pradesh 517504, India",
    image: "assets/images/destinations/tirupati-balaji-temple.jpg",
    alt: "Tirupati Balaji Temple on Tirumala hills",
    description:
      "Sri Venkateswara Swami Temple atop the Tirumala hills, one of India's major pilgrimage sites.",
    lat: 13.6833,
    lng: 79.3472,
  },
  {
    id: "mysore-palace",
    name: "Mysore Palace",
    category: "Tourist",
    city: "Mysuru, Karnataka",
    address: "Sayyaji Rao Rd, Agrahara, Mysuru, Karnataka 570001, India",
    image: "assets/images/destinations/mysore-palace.jpg",
    alt: "Royal facade of Mysore Palace in Mysuru",
    description:
      "Grand royal palace in Mysuru famous for its Indo-Saracenic architecture and heritage halls.",
    lat: 12.3052,
    lng: 76.6552,
  },
];

function getRecommendedTripPlaces(recommendedConfig, catalogList) {
  const sourceCatalog = catalogList || TRIPFLOW_CATALOG;
  return recommendedConfig.placeNames
    .map(function (name) {
      return sourceCatalog.find(function (place) {
        return place.name.toLowerCase() === name.toLowerCase();
      });
    })
    .filter(Boolean);
}

function getDestinationRegion(place, recommendedConfig) {
  const isRecommended = recommendedConfig.placeNames.some(function (name) {
    return name.toLowerCase() === place.name.toLowerCase();
  });
  if (isRecommended) {
    return "recommended";
  }

  const addr = place.address.toLowerCase();
  if (addr.indexOf(", pune,") !== -1 || addr.indexOf("pune, maharashtra") !== -1) {
    return "pune";
  }
  if (addr.indexOf("maharashtra") !== -1) {
    return "maharashtra";
  }
  return "india";
}

function loadRawStoredSelectedPlaceIds() {
  try {
    const raw = window.sessionStorage.getItem(SELECTED_PLACES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const uniqueIds = [];
    parsed.forEach(function (id) {
      if (typeof id === "string" && id.trim() !== "" && uniqueIds.indexOf(id) === -1) {
        uniqueIds.push(id);
      }
    });
    return uniqueIds;
  } catch (error) {
    return [];
  }
}

function loadStoredSelectedPlaceIds(catalogList) {
  const sourceCatalog = catalogList || TRIPFLOW_CATALOG;
  const rawIds = loadRawStoredSelectedPlaceIds();
  return rawIds.filter(function (id) {
    return sourceCatalog.some(function (place) {
      return place.id === id;
    });
  });
}

function formatCityFromAddress(address) {
  const parts = String(address || "")
    .split(",")
    .map(function (part) {
      return part.trim();
    })
    .filter(Boolean);
  if (parts.length >= 3) {
    return parts[parts.length - 3];
  }
  return parts[0] || "";
}

function getFallbackImageForCategory(category) {
  return String(category || "").trim().toLowerCase() === "religious"
    ? "assets/images/religious-destinations.svg"
    : "assets/images/tourist-destinations.svg";
}

function resolveDestinationImageUrl(imagePath, category) {
  const cleaned = String(imagePath || "").trim().replace(/\\/g, "/");
  if (!cleaned) {
    return getFallbackImageForCategory(category);
  }
  if (cleaned.indexOf("/assets/") === 0) {
    return cleaned.slice(1);
  }
  if (cleaned.indexOf("frontend/assets/") === 0) {
    return cleaned.slice("frontend/".length);
  }
  if (cleaned.indexOf("/frontend/assets/") === 0) {
    return cleaned.slice("/frontend/".length);
  }
  return cleaned;
}

function applyImageWithFallback(imgElement, imagePath, altText, category) {
  if (!imgElement) {
    return;
  }
  const fallbackUrl = getFallbackImageForCategory(category);
  const resolvedUrl = resolveDestinationImageUrl(imagePath, category);

  imgElement.alt = altText || "TripFlow destination image";
  imgElement.decoding = "async";
  imgElement.dataset.fallbackApplied = "";

  imgElement.addEventListener("error", function () {
    if (imgElement.dataset.fallbackApplied === "1") {
      return;
    }
    imgElement.dataset.fallbackApplied = "1";
    imgElement.src = fallbackUrl;
  });

  imgElement.src = resolvedUrl;
}

function mapApiPlaceToCatalogItem(apiPlace) {
  const rawName = String(apiPlace.Place_Name || "").trim();
  const rawSlug = String(apiPlace.slug || "").trim();
  const fallbackMatch = TRIPFLOW_CATALOG.find(function (item) {
    return (
      (rawSlug && item.id === rawSlug) ||
      (rawName && item.name.toLowerCase() === rawName.toLowerCase())
    );
  });

  const placeName = rawName || (fallbackMatch && fallbackMatch.name) || "";
  const placeType =
    apiPlace.Place_Type === "Religious" || apiPlace.Place_Type === "Tourist"
      ? apiPlace.Place_Type
      : (fallbackMatch && fallbackMatch.category) || "Tourist";
  const address =
    String(apiPlace.Address || "").trim() ||
    (fallbackMatch && fallbackMatch.address) ||
    "";
  const generatedSlug = placeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const slug =
    rawSlug || (fallbackMatch && fallbackMatch.id) || generatedSlug || "place";

  const rawLat = apiPlace.Latitude;
  const rawLng = apiPlace.Longitude;
  const parsedLat =
    rawLat !== null && rawLat !== undefined && rawLat !== ""
      ? Number(rawLat)
      : NaN;
  const parsedLng =
    rawLng !== null && rawLng !== undefined && rawLng !== ""
      ? Number(rawLng)
      : NaN;

  return {
    placeId: apiPlace.Place_ID || null,
    id: slug,
    name: placeName,
    category: placeType,
    city: (fallbackMatch && fallbackMatch.city) || formatCityFromAddress(address),
    address: address,
    image: resolveDestinationImageUrl(
      apiPlace.image || (fallbackMatch && fallbackMatch.image),
      placeType
    ),
    alt:
      apiPlace.alt ||
      (fallbackMatch && fallbackMatch.alt) ||
      placeName + " (" + placeType + " destination)",
    description:
      (fallbackMatch && fallbackMatch.description) ||
      placeType +
        " destination in " +
        (formatCityFromAddress(address) || "India") +
        ".",
    lat: Number.isFinite(parsedLat)
      ? parsedLat
      : fallbackMatch
      ? fallbackMatch.lat
      : null,
    lng: Number.isFinite(parsedLng)
      ? parsedLng
      : fallbackMatch
      ? fallbackMatch.lng
      : null,
  };
}

function deduplicateCatalog(items) {
  const seenIds = new Set();
  const seenNames = new Set();
  const uniqueItems = [];

  items.forEach(function (item) {
    if (!item || !item.id || !item.name) {
      return;
    }
    const idKey = item.id.toLowerCase();
    const nameKey = item.name.toLowerCase();
    if (seenIds.has(idKey) || seenNames.has(nameKey)) {
      return;
    }
    seenIds.add(idKey);
    seenNames.add(nameKey);
    uniqueItems.push(item);
  });

  return uniqueItems;
}

function saveStoredSelectedPlaceIds(ids) {
  try {
    window.sessionStorage.setItem(
      SELECTED_PLACES_STORAGE_KEY,
      JSON.stringify(ids)
    );
  } catch (error) {
    // Ignore storage errors in restricted environments
  }
}

/* ---------------------------------------------------------
   User Trip Planner Page (planner.html)
   Supports Google Maps API when configured, with transparent
   demonstration distance estimates when no API key is present.
   --------------------------------------------------------- */
const destinationCatalogEl = document.getElementById("destinationCatalog");

if (destinationCatalogEl) {
  const DEFAULT_ADMIN_MAX_DISTANCE_KM = 500;
  const ADMIN_LIMIT_STORAGE_KEY = "tripflow_admin_max_distance_km";
  let activePlannerCatalog = TRIPFLOW_CATALOG.slice();
  let activeRecommendedTrip = DEFAULT_RECOMMENDED_TRIP;
  let apiMaxDistanceKm = null;
  let hasCatalogHydrated = false;

  // Reference city coordinates for offline demonstration estimates
  const DEMO_STARTING_CITIES = [
    { name: "Pune", aliases: ["pune"], lat: 18.5204, lng: 73.8567 },
    { name: "Mumbai", aliases: ["mumbai", "bombay"], lat: 19.076, lng: 72.8777 },
    { name: "Nashik", aliases: ["nashik", "nasik"], lat: 19.9975, lng: 73.7898 },
    {
      name: "Chhatrapati Sambhajinagar",
      aliases: ["chhatrapati sambhajinagar", "sambhajinagar", "aurangabad"],
      lat: 19.8762,
      lng: 75.3433,
    },
    { name: "Kolhapur", aliases: ["kolhapur"], lat: 16.705, lng: 74.2433 },
    { name: "Satara", aliases: ["satara"], lat: 17.6805, lng: 74.0183 },
    { name: "Shirdi", aliases: ["shirdi"], lat: 19.7645, lng: 74.4762 },
    { name: "Thane", aliases: ["thane"], lat: 19.2183, lng: 72.9781 },
    { name: "Solapur", aliases: ["solapur"], lat: 17.6599, lng: 75.9064 },
    { name: "Nagpur", aliases: ["nagpur"], lat: 21.1458, lng: 79.0882 },
    { name: "Lonavala", aliases: ["lonavala"], lat: 18.7557, lng: 73.4091 },
    {
      name: "Ahilyanagar",
      aliases: ["ahilyanagar", "ahmednagar"],
      lat: 19.0948,
      lng: 74.748,
    },
    { name: "Agra", aliases: ["agra"], lat: 27.1767, lng: 78.0081 },
    { name: "Amritsar", aliases: ["amritsar"], lat: 31.634, lng: 74.8723 },
    { name: "Varanasi", aliases: ["varanasi", "banaras", "kashi"], lat: 25.3176, lng: 82.9739 },
    { name: "Jaipur", aliases: ["jaipur"], lat: 26.9124, lng: 75.7873 },
    { name: "Tirupati", aliases: ["tirupati"], lat: 13.6288, lng: 79.4192 },
    { name: "Mysuru", aliases: ["mysuru", "mysore"], lat: 12.2958, lng: 76.6394 },
  ];

  // Planner DOM Elements
  const adminDistanceLimitDisplay = document.getElementById(
    "adminDistanceLimitDisplay"
  );
  const routeModeBadge = document.getElementById("routeModeBadge");
  const startLocationInput = document.getElementById("startLocationInput");
  const startLocationError = document.getElementById("startLocationError");
  const travelModeSelect = document.getElementById("travelModeSelect");
  const routePreferenceSelect = document.getElementById("routePreferenceSelect");
  const useCurrentLocationBtn = document.getElementById(
    "useCurrentLocationBtn"
  );
  const currentLocationStatus = document.getElementById(
    "currentLocationStatus"
  );
  const destinationSearchInput = document.getElementById(
    "destinationSearchInput"
  );
  const filterButtons = document.querySelectorAll(".filter-btn");
  const catalogCountText = document.getElementById("catalogCountText");
  const destinationSelectorCard = document.getElementById(
    "destinationSelectorCard"
  );

  const selectedDestinationsList = document.getElementById(
    "selectedDestinationsList"
  );
  const selectedDestinationsError = document.getElementById(
    "selectedDestinationsError"
  );
  const selectedCountBadge = document.getElementById("selectedCountBadge");
  const calculateRouteBtn = document.getElementById("calculateRouteBtn");
  const resetTripBtn = document.getElementById("resetTripBtn");

  const plannerStatus = document.getElementById("plannerStatus");
  const summaryPlaceholder = document.getElementById("summaryPlaceholder");
  const summaryResults = document.getElementById("summaryResults");
  const calculationSourceNotice = document.getElementById(
    "calculationSourceNotice"
  );
  const limitValidationBanner = document.getElementById(
    "limitValidationBanner"
  );
  const limitValidationTitle = document.getElementById("limitValidationTitle");
  const limitValidationText = document.getElementById("limitValidationText");
  const summaryDistance = document.getElementById("summaryDistance");
  const summaryDuration = document.getElementById("summaryDuration");
  const summaryMaxLimit = document.getElementById("summaryMaxLimit");
  const summaryStartLocation = document.getElementById("summaryStartLocation");
  const summaryStopCount = document.getElementById("summaryStopCount");
  const summaryRouteList = document.getElementById("summaryRouteList");
  const tripSaveStatus = document.getElementById("tripSaveStatus");
  const confirmSaveTripBtn = document.getElementById("confirmSaveTripBtn");
  const startSavedTripBtn = document.getElementById("startSavedTripBtn");
  const viewSavedTripLink = document.getElementById("viewSavedTripLink");
  const modifyTripBtn = document.getElementById("modifyTripBtn");
  const summaryResetBtn = document.getElementById("summaryResetBtn");
  const tripMapCanvas = document.getElementById("tripMapCanvas");
  const tripMapFallback = document.getElementById("tripMapFallback");
  const tripMapStatusTag = document.getElementById("tripMapStatusTag");

  // Planner State (preserves raw IDs from Explore until API hydration completes)
  let selectedIds = loadRawStoredSelectedPlaceIds();
  let activeCategory = "all";
  let hasCalculatedRoute = false;
  let lastCalculatedRoute = null;
  let lastCalculatedStartLocation = "";
  let lastSavedRouteSignature = null;
  let lastSavedTripId = null;
  let isSavingTrip = false;
  let isStartingSavedTrip = false;
  let currentAuthUser = null;
  let tripMapInstance = null;
  let tripMapMarkers = [];
  let tripMapPolyline = null;
  let mapsBrowserAuthFailed = false;
  let mapsBrowserMode = "unconfigured";
  let mapsBrowserStatus = "unconfigured"; // unconfigured | loading | ready | error

  // Reads administrator-configured max distance (API -> localStorage -> 500 km default)
  function getAdminDistanceLimitKm() {
    if (
      typeof apiMaxDistanceKm === "number" &&
      Number.isFinite(apiMaxDistanceKm) &&
      apiMaxDistanceKm > 0
    ) {
      return Math.round(apiMaxDistanceKm);
    }
    try {
      const storedValue = window.localStorage.getItem(ADMIN_LIMIT_STORAGE_KEY);
      if (storedValue !== null) {
        const parsed = Number(storedValue);
        if (Number.isFinite(parsed) && parsed > 0) {
          return Math.round(parsed);
        }
      }
    } catch (error) {
      // Ignore storage read errors in restricted environments
    }
    return DEFAULT_ADMIN_MAX_DISTANCE_KM;
  }

  // Checks if Google Maps Directions API is loaded and configured
  function isGoogleMapsReady() {
    return (
      typeof window.google !== "undefined" &&
      window.google.maps &&
      typeof window.google.maps.DirectionsService === "function"
    );
  }

  function updateHeaderBadges() {
    const adminLimit = getAdminDistanceLimitKm();
    adminDistanceLimitDisplay.textContent = adminLimit + " km";
    if (lastCalculatedRoute && lastCalculatedRoute.source === "google-maps") {
      routeModeBadge.textContent =
        mapsBrowserMode === "demo-key"
          ? "Genuine Google Maps (Demo Key)"
          : "Genuine Google Maps Route";
      return;
    }
    if (lastCalculatedRoute && lastCalculatedRoute.source === "demo") {
      routeModeBadge.textContent = "Demo Mode (Offline Estimates)";
      return;
    }
    if (isGoogleMapsReady()) {
      routeModeBadge.textContent =
        mapsBrowserMode === "demo-key"
          ? "Map Ready (Demo Key)"
          : "Google Maps Ready";
    } else {
      routeModeBadge.textContent = "Demo Data (No API Key)";
    }
  }

  function findPlannerPlace(idOrSlug) {
    return activePlannerCatalog.find(function (place) {
      return (
        place.id === idOrSlug ||
        (place.placeId !== null &&
          place.placeId !== undefined &&
          String(place.placeId) === String(idOrSlug))
      );
    });
  }

  function getSelectedDestinations() {
    return selectedIds
      .map(function (id) {
        return findPlannerPlace(id);
      })
      .filter(Boolean);
  }

  function reconcileSelectedIdsWithCatalog() {
    const validUnique = [];
    selectedIds.forEach(function (id) {
      const matched = findPlannerPlace(id);
      if (matched && validUnique.indexOf(matched.id) === -1) {
        validUnique.push(matched.id);
      }
    });
    selectedIds = validUnique;
    saveStoredSelectedPlaceIds(selectedIds);
  }

  function formatDurationMinutes(totalMinutes) {
    const rounded = Math.max(1, Math.round(totalMinutes));
    const hours = Math.floor(rounded / 60);
    const minutes = rounded % 60;
    if (hours === 0) {
      return minutes + " mins";
    }
    if (minutes === 0) {
      return hours + (hours === 1 ? " hr" : " hrs");
    }
    return hours + (hours === 1 ? " hr " : " hrs ") + minutes + " mins";
  }

  // Haversine great-circle distance in kilometers
  function calculateHaversineKm(lat1, lng1, lat2, lng2) {
    const toRad = Math.PI / 180;
    const earthRadiusKm = 6371;
    const dLat = (lat2 - lat1) * toRad;
    const dLng = (lng2 - lng1) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) *
        Math.cos(lat2 * toRad) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusKm * c;
  }

  function resolveDemoStartingPoint(rawStartLocation) {
    const coordMatch = rawStartLocation
      .trim()
      .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const parsedLat = Number(coordMatch[1]);
      const parsedLng = Number(coordMatch[2]);
      if (
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180
      ) {
        return {
          lat: parsedLat,
          lng: parsedLng,
          matchedCity: "Current GPS Coordinates",
          usedFallbackReference: false,
        };
      }
    }

    const normalized = rawStartLocation.trim().toLowerCase();
    for (let i = 0; i < DEMO_STARTING_CITIES.length; i++) {
      const city = DEMO_STARTING_CITIES[i];
      const matched = city.aliases.some(function (alias) {
        return normalized.includes(alias);
      });
      if (matched) {
        return {
          lat: city.lat,
          lng: city.lng,
          matchedCity: city.name,
          usedFallbackReference: false,
        };
      }
    }

    // Fallback reference point when custom starting text is outside offline lookup
    return {
      lat: DEMO_STARTING_CITIES[0].lat,
      lng: DEMO_STARTING_CITIES[0].lng,
      matchedCity: DEMO_STARTING_CITIES[0].name,
      usedFallbackReference: true,
    };
  }

  // Checks whether selected stops constitute the fixed-order Manache 5 Ganpati trip
  function isManache5Selection(selectedPlaces) {
    const canonicalNames = activeRecommendedTrip.placeNames || [];
    const titleLower = String(activeRecommendedTrip.title || "").toLowerCase();
    if (titleLower.indexOf("manache 5") === -1 || canonicalNames.length < 2) {
      return false;
    }
    if (selectedPlaces.length !== canonicalNames.length) {
      return false;
    }
    const selectedSet = new Set(
      selectedPlaces.map(function (place) {
        return place.name.toLowerCase();
      })
    );
    return canonicalNames.every(function (name) {
      return selectedSet.has(name.toLowerCase());
    });
  }

  function orderSelectedPlacesForFixedTrip(selectedPlaces) {
    const canonicalLower = (activeRecommendedTrip.placeNames || []).map(
      function (name) {
        return name.toLowerCase();
      }
    );
    return selectedPlaces.slice().sort(function (a, b) {
      return (
        canonicalLower.indexOf(a.name.toLowerCase()) -
        canonicalLower.indexOf(b.name.toLowerCase())
      );
    });
  }

  // Builds a deterministic demonstration route (preserving fixed order for Manache 5)
  function calculateDemoRoute(startLocationText, selectedPlaces, options) {
    const preserveOrder = Boolean(options && options.preserveOrder);
    const startPoint = resolveDemoStartingPoint(startLocationText);
    const remaining = preserveOrder
      ? orderSelectedPlacesForFixedTrip(selectedPlaces)
      : selectedPlaces.slice();
    const legs = [];
    const ROAD_FACTOR = 1.28;
    const AVG_SPEED_KMH = 50;

    let currentLat = startPoint.lat;
    let currentLng = startPoint.lng;
    let currentLabel = startLocationText;
    let totalDistanceKm = 0;
    let totalMinutes = 0;

    while (remaining.length > 0) {
      let nextIndex = 0;
      let chosenStraightKm = calculateHaversineKm(
        currentLat,
        currentLng,
        remaining[0].lat,
        remaining[0].lng
      );

      if (!preserveOrder) {
        for (let i = 1; i < remaining.length; i++) {
          const dist = calculateHaversineKm(
            currentLat,
            currentLng,
            remaining[i].lat,
            remaining[i].lng
          );
          if (dist < chosenStraightKm) {
            chosenStraightKm = dist;
            nextIndex = i;
          }
        }
      }

      const nextPlace = remaining.splice(nextIndex, 1)[0];
      const legDistanceKm = Math.max(
        1,
        Math.round(chosenStraightKm * ROAD_FACTOR)
      );
      const legMinutes = Math.max(
        10,
        Math.round((legDistanceKm / AVG_SPEED_KMH) * 60)
      );

      totalDistanceKm += legDistanceKm;
      totalMinutes += legMinutes;

      legs.push({
        from: currentLabel,
        to: nextPlace.name,
        category: nextPlace.category,
        distanceKm: legDistanceKm,
        durationMinutes: legMinutes,
      });

      currentLat = nextPlace.lat;
      currentLng = nextPlace.lng;
      currentLabel = nextPlace.name;
    }

    return {
      source: "demo",
      matchedCity: startPoint.matchedCity,
      usedFallbackReference: startPoint.usedFallbackReference,
      totalDistanceKm: totalDistanceKm,
      totalMinutes: totalMinutes,
      legs: legs,
    };
  }

  // Calls protected backend Google Maps route endpoint when authenticated
  async function calculateBackendGoogleMapsRoute(
    startLocationText,
    selectedPlaces,
    preserveOrder
  ) {
    const placeIds = selectedPlaces.map(function (place) {
      return place.placeId;
    });
    const selectedTravelMode = travelModeSelect ? travelModeSelect.value : "DRIVE";
    const selectedPreference = routePreferenceSelect ? routePreferenceSelect.value : "fastest";
    const response = await fetch("/api/routes/calculate", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        starting_location: startLocationText,
        place_ids: placeIds,
        preserve_order: preserveOrder,
        travel_mode: selectedTravelMode,
        route_preference: selectedPreference,
      }),
    });

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : null;

    if (!response.ok) {
      const error = new Error(
        (data && data.detail) ||
          "Google Maps route service is currently unavailable."
      );
      error.status = response.status;
      throw error;
    }

    const orderedStops = Array.isArray(data && data.ordered_stops)
      ? data.ordered_stops
      : [];
    return {
      source: "google-maps",
      travelMode: data.travel_mode || "DRIVE",
      routePreference: data.route_preference || "fastest",
      optimizationStrategy: data.optimization_strategy || "",
      alternativesCompared: data.alternatives_compared || 1,
      totalDistanceKm: data.total_distance_km,
      totalMinutes: data.total_duration_minutes,
      estimatedTime:
        data.estimated_time ||
        formatDurationMinutes(data.total_duration_minutes),
      startCoordinates: data.start_coordinates || null,
      overviewPolyline: data.overview_polyline || null,
      orderedPlaceIds: data.ordered_place_ids || [],
      legs: orderedStops.map(function (stop) {
        return {
          placeId: stop.Place_ID,
          from: stop.from_location,
          to: stop.Place_Name,
          category: stop.Place_Type,
          address: stop.Address,
          lat: stop.Latitude,
          lng: stop.Longitude,
          distanceKm: stop.distance_km,
          durationMinutes: stop.duration_minutes,
        };
      }),
    };
  }

  // Calculates route via Google Maps DirectionsService when SDK is configured
  function calculateGoogleMapsRoute(startLocationText, selectedPlaces, options) {
    const preserveOrder = Boolean(options && options.preserveOrder);
    const workingPlaces = preserveOrder
      ? orderSelectedPlacesForFixedTrip(selectedPlaces)
      : selectedPlaces.slice();

    return new Promise(function (resolve, reject) {
      const directionsService = new window.google.maps.DirectionsService();
      const destinationPlace = workingPlaces[workingPlaces.length - 1];
      const intermediatePlaces = workingPlaces.slice(0, -1);
      const waypoints = intermediatePlaces.map(function (place) {
        const location =
          typeof place.lat === "number" && typeof place.lng === "number"
            ? { lat: place.lat, lng: place.lng }
            : place.address;
        return { location: location, stopover: true };
      });
      const destinationLoc =
        typeof destinationPlace.lat === "number" &&
        typeof destinationPlace.lng === "number"
          ? { lat: destinationPlace.lat, lng: destinationPlace.lng }
          : destinationPlace.address;

      const optimizeRequested = !preserveOrder && waypoints.length > 1;
      directionsService.route(
        {
          origin: startLocationText,
          destination: destinationLoc,
          waypoints: waypoints,
          optimizeWaypoints: optimizeRequested,
          travelMode: window.google.maps.TravelMode.DRIVING,
        },
        function (result, status) {
          if (status !== "OK" || !result || !result.routes || !result.routes[0]) {
            reject(new Error("Google Maps route request failed (" + status + ")."));
            return;
          }

          const route = result.routes[0];
          let totalMeters = 0;
          let totalSeconds = 0;
          const rawOrder = Array.isArray(route.waypoint_order)
            ? route.waypoint_order
            : [];
          const hasValidPermutation =
            optimizeRequested &&
            rawOrder.length === intermediatePlaces.length &&
            rawOrder.every(function (idx) {
              return (
                Number.isInteger(idx) &&
                idx >= 0 &&
                idx < intermediatePlaces.length
              );
            }) &&
            new Set(rawOrder).size === intermediatePlaces.length;

          const orderedIntermediates = hasValidPermutation
            ? rawOrder.map(function (idx) {
                return intermediatePlaces[idx];
              })
            : intermediatePlaces;
          const orderedStops = orderedIntermediates.concat([destinationPlace]);

          const firstStart =
            route.legs && route.legs[0] && route.legs[0].start_location
              ? {
                  lat: route.legs[0].start_location.lat(),
                  lng: route.legs[0].start_location.lng(),
                }
              : null;

          const legs = route.legs.map(function (leg, idx) {
            const meters = leg.distance ? leg.distance.value : 0;
            const seconds = leg.duration ? leg.duration.value : 0;
            totalMeters += meters;
            totalSeconds += seconds;
            const stop = orderedStops[idx];
            const endLat =
              stop && typeof stop.lat === "number"
                ? stop.lat
                : leg.end_location
                ? leg.end_location.lat()
                : null;
            const endLng =
              stop && typeof stop.lng === "number"
                ? stop.lng
                : leg.end_location
                ? leg.end_location.lng()
                : null;

            return {
              placeId: stop ? stop.placeId : null,
              from: idx === 0 ? startLocationText : orderedStops[idx - 1].name,
              to: stop ? stop.name : leg.end_address,
              category: stop ? stop.category : "",
              address: stop ? stop.address : leg.end_address,
              lat: endLat,
              lng: endLng,
              distanceKm: Number((meters / 1000).toFixed(2)),
              durationMinutes: Math.round(seconds / 60),
            };
          });

          const totalKm = Number((totalMeters / 1000).toFixed(2));
          const totalMins = Math.round(totalSeconds / 60);
          const encodedPolyline =
            route.overview_polyline && typeof route.overview_polyline === "string"
              ? route.overview_polyline
              : route.overview_polyline && route.overview_polyline.points
              ? route.overview_polyline.points
              : null;

          resolve({
            source: "google-maps",
            totalDistanceKm: totalKm,
            totalMinutes: totalMins,
            estimatedTime: formatDurationMinutes(totalMins),
            startCoordinates: firstStart,
            overviewPolyline: encodedPolyline,
            orderedPlaceIds: orderedStops
              .map(function (s) {
                return s ? s.placeId : null;
              })
              .filter(Boolean),
            legs: legs,
          });
        }
      );
    });
  }

  function decodeGooglePolyline(encoded) {
    if (!encoded || typeof encoded !== "string") {
      return [];
    }
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
      let result = 0;
      let shift = 0;
      let byteVal = 0;
      do {
        byteVal = encoded.charCodeAt(index++) - 63;
        result |= (byteVal & 0x1f) << shift;
        shift += 5;
      } while (byteVal >= 0x20 && index < encoded.length);
      const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lat += dLat;

      result = 0;
      shift = 0;
      do {
        byteVal = encoded.charCodeAt(index++) - 63;
        result |= (byteVal & 0x1f) << shift;
        shift += 5;
      } while (byteVal >= 0x20 && index < encoded.length);
      const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lng += dLng;

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
  }

  function setMapFallbackState(message, tagText, isError) {
    if (!tripMapCanvas || !tripMapFallback || !tripMapStatusTag) {
      return;
    }
    tripMapCanvas.hidden = true;
    tripMapFallback.hidden = false;
    tripMapFallback.textContent = message;
    tripMapFallback.classList.toggle("is-error", Boolean(isError));
    tripMapStatusTag.textContent = tagText;
  }

  function clearRenderedMapLayers() {
    tripMapMarkers.forEach(function (marker) {
      marker.setMap(null);
    });
    tripMapMarkers = [];
    if (tripMapPolyline) {
      tripMapPolyline.setMap(null);
      tripMapPolyline = null;
    }
  }

  function renderTripMap(startLocationText, routeData) {
    if (!tripMapCanvas || !tripMapFallback || !tripMapStatusTag) {
      return;
    }

    if (mapsBrowserAuthFailed || mapsBrowserStatus === "error") {
      setMapFallbackState(
        "Google Maps browser key is invalid or failed authentication. Verify the browser-restricted Maps JavaScript API key.",
        "Map Key Invalid",
        true
      );
      return;
    }

    if (mapsBrowserStatus === "unconfigured") {
      setMapFallbackState(
        "Interactive Google Map requires a browser-restricted Maps JavaScript API key configuration. Demo distance estimates remain clearly labelled above when available.",
        "Map Key Not Set",
        false
      );
      return;
    }

    if (
      typeof window.google === "undefined" ||
      !window.google.maps ||
      typeof window.google.maps.Map !== "function"
    ) {
      setMapFallbackState(
        "Loading interactive Google Map...",
        "Loading Map",
        false
      );
      return;
    }

    tripMapFallback.hidden = true;
    tripMapCanvas.hidden = false;

    if (!tripMapInstance) {
      tripMapInstance = new window.google.maps.Map(tripMapCanvas, {
        center: { lat: 18.5204, lng: 73.8567 },
        zoom: 11,
        mapTypeControl: false,
        streetViewControl: false,
      });
    }

    clearRenderedMapLayers();
    const bounds = new window.google.maps.LatLngBounds();
    const infoWindow = new window.google.maps.InfoWindow();
    let plottedPoints = 0;

    function attachMarkerPopup(marker, htmlText) {
      marker.addListener("click", function () {
        infoWindow.setContent(htmlText);
        infoWindow.open(tripMapInstance, marker);
      });
    }

    if (
      routeData &&
      routeData.source === "google-maps" &&
      Array.isArray(routeData.legs)
    ) {
      if (
        routeData.startCoordinates &&
        typeof routeData.startCoordinates.lat === "number" &&
        typeof routeData.startCoordinates.lng === "number"
      ) {
        const startMarker = new window.google.maps.Marker({
          position: routeData.startCoordinates,
          map: tripMapInstance,
          label: "S",
          title: "Start: " + (startLocationText || "Starting Location"),
        });
        attachMarkerPopup(
          startMarker,
          "<strong>Start:</strong> " +
            String(startLocationText || "Starting Location").replace(/[<>&]/g, "")
        );
        tripMapMarkers.push(startMarker);
        bounds.extend(routeData.startCoordinates);
        plottedPoints += 1;
      }

      routeData.legs.forEach(function (leg, idx) {
        if (typeof leg.lat === "number" && typeof leg.lng === "number") {
          const pos = { lat: leg.lat, lng: leg.lng };
          const stopMarker = new window.google.maps.Marker({
            position: pos,
            map: tripMapInstance,
            label: String(idx + 1),
            title: idx + 1 + ". " + leg.to,
          });
          const safeStop = String(leg.to || "").replace(/[<>&]/g, "");
          const safeFrom = String(leg.from || "").replace(/[<>&]/g, "");
          attachMarkerPopup(
            stopMarker,
            "<strong>Stop " +
              (idx + 1) +
              ": " +
              safeStop +
              "</strong><br>" +
              leg.distanceKm +
              " km from " +
              safeFrom
          );
          tripMapMarkers.push(stopMarker);
          bounds.extend(pos);
          plottedPoints += 1;
        }
      });

      const decodedPath = decodeGooglePolyline(routeData.overviewPolyline);
      if (decodedPath.length > 1) {
        tripMapPolyline = new window.google.maps.Polyline({
          path: decodedPath,
          geodesic: true,
          strokeColor: "#0F4C81",
          strokeOpacity: 0.9,
          strokeWeight: 4,
          map: tripMapInstance,
        });
        decodedPath.forEach(function (pt) {
          bounds.extend(pt);
        });
        plottedPoints += decodedPath.length;
      }

      tripMapStatusTag.textContent =
        mapsBrowserMode === "demo-key"
          ? "Google Maps (Demo Key)"
          : "Google Maps Route";
    } else {
      const selectedPlaces = getSelectedDestinations();
      selectedPlaces.forEach(function (place, idx) {
        if (typeof place.lat === "number" && typeof place.lng === "number") {
          const pos = { lat: place.lat, lng: place.lng };
          const stopMarker = new window.google.maps.Marker({
            position: pos,
            map: tripMapInstance,
            label: String(idx + 1),
            title: place.name,
          });
          tripMapMarkers.push(stopMarker);
          bounds.extend(pos);
          plottedPoints += 1;
        }
      });

      tripMapStatusTag.textContent =
        routeData && routeData.source === "demo"
          ? "Demo Mode (No Route Line)"
          : "Selected Stops Preview";
    }

    if (plottedPoints > 1) {
      tripMapInstance.fitBounds(bounds);
    } else if (plottedPoints === 1) {
      tripMapInstance.setCenter(bounds.getCenter());
      tripMapInstance.setZoom(13);
    }
  }

  function savePersistedSavedTrip(payload) {
    try {
      if (!payload) {
        window.sessionStorage.removeItem(SAVED_TRIP_SESSION_KEY);
        return;
      }
      window.sessionStorage.setItem(SAVED_TRIP_SESSION_KEY, JSON.stringify(payload));
    } catch (error) {
      // Ignore storage failures
    }
  }

  function loadPersistedSavedTrip() {
    try {
      const raw = window.sessionStorage.getItem(SAVED_TRIP_SESSION_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (error) {
      return null;
    }
  }

  function invalidateSavedTripState() {
    lastCalculatedRoute = null;
    lastCalculatedStartLocation = "";
    lastSavedRouteSignature = null;
    lastSavedTripId = null;
    savePersistedSavedTrip(null);
    if (tripSaveStatus) {
      clearFormStatus(tripSaveStatus);
    }
    if (confirmSaveTripBtn) {
      confirmSaveTripBtn.disabled = false;
      confirmSaveTripBtn.textContent = "Confirm & Save Trip";
    }
    if (startSavedTripBtn) {
      startSavedTripBtn.hidden = true;
      startSavedTripBtn.disabled = false;
      startSavedTripBtn.textContent = "Start Trip";
    }
    if (viewSavedTripLink) {
      viewSavedTripLink.hidden = true;
    }
  }

  function buildTripSignature(startLoc, routeData) {
    if (!routeData || !Array.isArray(routeData.legs)) {
      return "";
    }
    const stopKey = routeData.legs
      .map(function (leg) {
        return String(leg.placeId || leg.to);
      })
      .join(",");
    return (
      startLoc.trim().toLowerCase() +
      "|" +
      stopKey +
      "|" +
      String(routeData.totalDistanceKm)
    );
  }

  function renderCatalog() {
    const query = destinationSearchInput.value.trim().toLowerCase();
    const filtered = activePlannerCatalog.filter(function (place) {
      const matchesCategory =
        activeCategory === "all" || place.category === activeCategory;
      const matchesSearch =
        query === "" ||
        place.name.toLowerCase().includes(query) ||
        place.city.toLowerCase().includes(query) ||
        place.address.toLowerCase().includes(query) ||
        place.category.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });

    catalogCountText.textContent =
      "Showing " +
      filtered.length +
      " of " +
      activePlannerCatalog.length +
      " destinations";

    destinationCatalogEl.textContent = "";

    if (filtered.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "catalog-empty";
      emptyBox.textContent =
        "No destinations match your search. Try clearing the search box or switching categories.";
      destinationCatalogEl.appendChild(emptyBox);
      return;
    }

    filtered.forEach(function (place) {
      const isSelected = selectedIds.indexOf(place.id) !== -1;

      const card = document.createElement("article");
      card.className = "catalog-item" + (isSelected ? " is-selected" : "");

      const top = document.createElement("div");
      top.className = "catalog-item-top";

      const imageWrap = document.createElement("div");
      imageWrap.className = "catalog-item-image-wrap";

      const img = document.createElement("img");
      img.className = "catalog-item-image";
      applyImageWithFallback(img, place.image, place.alt, place.category);
      imageWrap.appendChild(img);

      const badge = document.createElement("span");
      badge.className =
        "destination-type " +
        (place.category === "Religious" ? "type-religious" : "type-tourist");
      badge.textContent = place.category;

      const title = document.createElement("h3");
      title.className = "catalog-item-title";
      title.textContent = place.name;

      const city = document.createElement("p");
      city.className = "catalog-item-city";
      city.textContent = place.city;

      const desc = document.createElement("p");
      desc.className = "catalog-item-desc";
      desc.textContent = place.description;

      top.appendChild(imageWrap);
      top.appendChild(badge);
      top.appendChild(title);
      top.appendChild(city);
      top.appendChild(desc);

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "catalog-add-btn" + (isSelected ? " added" : "");
      actionBtn.textContent = isSelected ? "Added (Click to Remove)" : "+ Add to Trip";
      actionBtn.setAttribute("data-place-id", place.id);
      actionBtn.addEventListener("click", function () {
        toggleDestinationSelection(place.id);
      });

      card.appendChild(top);
      card.appendChild(actionBtn);
      destinationCatalogEl.appendChild(card);
    });
  }

  function renderSelectedDestinations() {
    const selectedPlaces = getSelectedDestinations();
    selectedCountBadge.textContent = selectedPlaces.length + " selected";
    selectedDestinationsList.textContent = "";

    if (selectedPlaces.length === 0) {
      const emptyState = document.createElement("div");
      emptyState.className = "selected-empty";
      emptyState.textContent =
        "No destinations selected yet. Add one or more tourist or religious places from Step 2.";
      selectedDestinationsList.appendChild(emptyState);
      return;
    }

    selectedPlaces.forEach(function (place, index) {
      const row = document.createElement("div");
      row.className = "selected-stop-row";

      const info = document.createElement("div");
      info.className = "selected-stop-info";

      const stopNum = document.createElement("span");
      stopNum.className = "stop-number";
      stopNum.textContent = String(index + 1);

      const meta = document.createElement("div");
      meta.className = "selected-stop-meta";

      const name = document.createElement("span");
      name.className = "selected-stop-name";
      name.textContent = place.name;

      const sub = document.createElement("span");
      sub.className = "selected-stop-sub";
      sub.textContent =
        place.category + " • " + (place.city || formatCityFromAddress(place.address));

      meta.appendChild(name);
      meta.appendChild(sub);
      info.appendChild(stopNum);
      info.appendChild(meta);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-stop-btn";
      removeBtn.textContent = "Remove";
      removeBtn.setAttribute("aria-label", "Remove " + place.name);
      removeBtn.addEventListener("click", function () {
        removeDestination(place.id);
      });

      row.appendChild(info);
      row.appendChild(removeBtn);
      selectedDestinationsList.appendChild(row);
    });
  }

  function toggleDestinationSelection(placeId) {
    const existingIndex = selectedIds.indexOf(placeId);
    if (existingIndex !== -1) {
      removeDestination(placeId);
      return;
    }

    if (!findPlannerPlace(placeId)) {
      return;
    }

    selectedIds.push(placeId);
    if (hasCatalogHydrated) {
      reconcileSelectedIdsWithCatalog();
    } else {
      saveStoredSelectedPlaceIds(selectedIds);
    }
    selectedDestinationsError.textContent = "";
    clearFormStatus(plannerStatus);
    invalidateSavedTripState();
    renderCatalog();
    renderSelectedDestinations();
    renderTripMap(startLocationInput.value.trim(), null);

    if (hasCalculatedRoute && startLocationInput.value.trim() !== "") {
      runRouteCalculation();
    }
  }

  function removeDestination(placeId) {
    selectedIds = selectedIds.filter(function (id) {
      return id !== placeId;
    });
    if (hasCatalogHydrated) {
      reconcileSelectedIdsWithCatalog();
    } else {
      saveStoredSelectedPlaceIds(selectedIds);
    }
    selectedDestinationsError.textContent = "";
    clearFormStatus(plannerStatus);
    invalidateSavedTripState();
    renderCatalog();
    renderSelectedDestinations();

    if (getSelectedDestinations().length === 0) {
      hasCalculatedRoute = false;
      summaryResults.hidden = true;
      summaryPlaceholder.hidden = false;
      renderTripMap("", null);
      return;
    }

    renderTripMap(startLocationInput.value.trim(), null);
    if (hasCalculatedRoute && startLocationInput.value.trim() !== "") {
      runRouteCalculation();
    }
  }

  function renderTripSummary(startLocationText, selectedPlaces, routeData) {
    const adminLimitKm = getAdminDistanceLimitKm();
    const isWithinLimit = routeData.totalDistanceKm <= adminLimitKm;
    const differenceKm =
      Math.round(Math.abs(adminLimitKm - routeData.totalDistanceKm) * 100) /
      100;

    summaryPlaceholder.hidden = true;
    summaryResults.hidden = false;

    lastCalculatedRoute = routeData;
    lastCalculatedStartLocation = startLocationText;
    if (tripSaveStatus) {
      clearFormStatus(tripSaveStatus);
    }
    if (confirmSaveTripBtn) {
      const sig = buildTripSignature(startLocationText, routeData);
      const alreadySaved =
        routeData.source === "google-maps" &&
        lastSavedRouteSignature !== null &&
        lastSavedRouteSignature === sig;
      confirmSaveTripBtn.disabled = alreadySaved;
      confirmSaveTripBtn.textContent = alreadySaved
        ? "Trip Saved"
        : "Confirm & Save Trip";
      if (startSavedTripBtn) {
        startSavedTripBtn.hidden = !(alreadySaved && lastSavedTripId);
      }
      if (viewSavedTripLink) {
        viewSavedTripLink.hidden = !alreadySaved;
      }
    }

    // 1. Source Notice (Google Maps API vs. Demonstration Mode)
    calculationSourceNotice.textContent = "";
    const noticeStrong = document.createElement("strong");
    if (routeData.source === "google-maps") {
      noticeStrong.textContent = "Google Maps Route: ";
      calculationSourceNotice.appendChild(noticeStrong);
      const modeLabel = routeData.travelMode === "WALK" ? "Walking" : "Driving";
      const prefLabel =
        routeData.routePreference === "shortest"
          ? "Shortest Distance"
          : "Fastest Time";
      const altText =
        routeData.alternativesCompared > 1
          ? " (compared " + routeData.alternativesCompared + " route alternatives)"
          : "";
      calculationSourceNotice.appendChild(
        document.createTextNode(
          modeLabel +
            " • " +
            prefLabel +
            altText +
            " calculated via Google Routes API."
        )
      );
    } else {
      noticeStrong.textContent = "Demonstration Data Only: ";
      calculationSourceNotice.appendChild(noticeStrong);
      const demoMessage = routeData.usedFallbackReference
        ? "Google Maps API credentials are not configured yet, and \"" +
          startLocationText +
          "\" is not in the offline city lookup. Sample distances are demonstrated from " +
          routeData.matchedCity +
          " as a reference point."
        : "Google Maps API credentials are not configured yet. Distances and travel times shown below are demonstration road estimates using sample coordinates for " +
          routeData.matchedCity +
          ".";
      calculationSourceNotice.appendChild(document.createTextNode(demoMessage));
    }

    // 2. Distance Limit Validation Banner
    limitValidationBanner.className =
      "limit-banner " + (isWithinLimit ? "limit-accepted" : "limit-exceeded");

    if (isWithinLimit) {
      limitValidationTitle.textContent = "Within Distance Limit";
      limitValidationText.textContent =
        "Your planned route (" +
        routeData.totalDistanceKm +
        " km) is within the administrator limit of " +
        adminLimitKm +
        " km (" +
        differenceKm +
        " km remaining).";
    } else {
      limitValidationTitle.textContent = "Exceeds Distance Limit";
      limitValidationText.textContent =
        "Your planned route (" +
        routeData.totalDistanceKm +
        " km) exceeds the administrator limit of " +
        adminLimitKm +
        " km by " +
        differenceKm +
        " km. Please remove or modify your selected destinations.";
    }

    // 3. Metrics & Details
    summaryDistance.textContent = routeData.totalDistanceKm + " km";
    summaryDuration.textContent = formatDurationMinutes(routeData.totalMinutes);
    summaryMaxLimit.textContent = adminLimitKm + " km";
    summaryStartLocation.textContent = startLocationText;
    summaryStopCount.textContent =
      selectedPlaces.length +
      (selectedPlaces.length === 1 ? " destination" : " destinations");

    // 4. Suggested Visiting Order
    summaryRouteList.textContent = "";
    routeData.legs.forEach(function (leg) {
      const li = document.createElement("li");
      const stopTitle = document.createElement("strong");
      stopTitle.textContent = leg.to;
      const meta = document.createElement("span");
      meta.className = "route-leg-meta";
      meta.textContent =
        " — " +
        leg.distanceKm +
        " km (" +
        formatDurationMinutes(leg.durationMinutes) +
        ") from " +
        leg.from;
      li.appendChild(stopTitle);
      li.appendChild(meta);
      summaryRouteList.appendChild(li);
    });

    renderTripMap(startLocationText, routeData);
  }

  function runRouteCalculation() {
    clearFormStatus(plannerStatus);
    const startLocationText = startLocationInput.value.trim();
    const selectedPlaces = getSelectedDestinations();
    let isValid = true;

    if (startLocationText === "") {
      showFieldError(
        startLocationInput,
        startLocationError,
        "Please enter your starting location."
      );
      isValid = false;
    } else {
      clearFieldError(startLocationInput, startLocationError, true);
    }

    if (selectedPlaces.length === 0) {
      selectedDestinationsError.textContent =
        "Please select at least one destination.";
      isValid = false;
    } else {
      selectedDestinationsError.textContent = "";
    }

    if (!isValid) {
      showFormStatus(
        plannerStatus,
        "error",
        "Enter a starting location and select at least one destination to calculate your route."
      );
      return;
    }

    invalidateSavedTripState();
    hasCalculatedRoute = true;
    const preserveOrder = isManache5Selection(selectedPlaces);
    const hasDatabasePlaceIds = selectedPlaces.every(function (place) {
      return Number.isInteger(place.placeId) && place.placeId > 0;
    });

    function handleDemoFallbackWithNotice(noticePrefix) {
      const missingDemoPlaces = selectedPlaces.filter(function (place) {
        return typeof place.lat !== "number" || typeof place.lng !== "number";
      });
      if (missingDemoPlaces.length > 0) {
        hasCalculatedRoute = false;
        summaryResults.hidden = true;
        summaryPlaceholder.hidden = false;
        showFormStatus(
          plannerStatus,
          "error",
          (noticePrefix ? noticePrefix + " " : "") +
            "Offline demonstration coordinates are unavailable for: " +
            missingDemoPlaces
              .map(function (p) {
                return p.name;
              })
              .join(", ") +
            "."
        );
        return;
      }

      if (noticePrefix) {
        showFormStatus(plannerStatus, "error", noticePrefix);
      }
      routeModeBadge.textContent = "Demo Mode (Offline Estimates)";
      const demoData = calculateDemoRoute(startLocationText, selectedPlaces, {
        preserveOrder: preserveOrder,
      });
      renderTripSummary(startLocationText, selectedPlaces, demoData);
    }

    if (hasDatabasePlaceIds) {
      calculateRouteBtn.disabled = true;
      calculateRouteBtn.textContent = "Calculating...";

      calculateBackendGoogleMapsRoute(
        startLocationText,
        selectedPlaces,
        preserveOrder
      )
        .then(function (routeData) {
          routeModeBadge.textContent =
            mapsBrowserMode === "demo-key"
              ? "Genuine Google Maps (Demo Key)"
              : "Genuine Google Maps Route";
          renderTripSummary(startLocationText, selectedPlaces, routeData);
        })
        .catch(function (error) {
          // Do not mask backend validation / max-distance rejections with Demo Mode
          if (error && error.status === 400) {
            hasCalculatedRoute = false;
            summaryResults.hidden = true;
            summaryPlaceholder.hidden = false;
            showFormStatus(plannerStatus, "error", error.message);
            return;
          }

          if (isGoogleMapsReady()) {
            return calculateGoogleMapsRoute(startLocationText, selectedPlaces, {
              preserveOrder: preserveOrder,
            })
              .then(function (sdkData) {
                routeModeBadge.textContent =
                  mapsBrowserMode === "demo-key"
                    ? "Genuine Google Maps (Demo Key)"
                    : "Genuine Google Maps Route";
                renderTripSummary(startLocationText, selectedPlaces, sdkData);
              })
              .catch(function (sdkErr) {
                handleDemoFallbackWithNotice(
                  sdkErr.message + " Showing demonstration estimates instead."
                );
              });
          }

          const notice =
            error && (error.status === 401 || error.status === 403)
              ? "Login as a user for live Google Maps calculation. Showing demonstration estimates instead."
              : (error && error.message ? error.message + " " : "") +
                "Showing demonstration estimates instead.";
          handleDemoFallbackWithNotice(notice);
        })
        .finally(function () {
          calculateRouteBtn.disabled = false;
          calculateRouteBtn.textContent = "Calculate Route";
        });
    } else if (isGoogleMapsReady()) {
      calculateRouteBtn.disabled = true;
      calculateRouteBtn.textContent = "Calculating...";

      calculateGoogleMapsRoute(startLocationText, selectedPlaces, {
        preserveOrder: preserveOrder,
      })
        .then(function (routeData) {
          routeModeBadge.textContent =
            mapsBrowserMode === "demo-key"
              ? "Genuine Google Maps (Demo Key)"
              : "Genuine Google Maps Route";
          renderTripSummary(startLocationText, selectedPlaces, routeData);
        })
        .catch(function (error) {
          handleDemoFallbackWithNotice(
            error.message + " Showing demonstration estimates instead."
          );
        })
        .finally(function () {
          calculateRouteBtn.disabled = false;
          calculateRouteBtn.textContent = "Calculate Route";
        });
    } else {
      handleDemoFallbackWithNotice("");
    }
  }

  function resetTripPlanner() {
    invalidateSavedTripState();
    startLocationInput.value = "";
    clearFieldError(startLocationInput, startLocationError, false);
    destinationSearchInput.value = "";
    activeCategory = "all";
    selectedIds = [];
    saveStoredSelectedPlaceIds(selectedIds);
    hasCalculatedRoute = false;
    selectedDestinationsError.textContent = "";
    clearFormStatus(plannerStatus);

    filterButtons.forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-category") === "all");
    });

    summaryResults.hidden = true;
    summaryPlaceholder.hidden = false;
    renderCatalog();
    renderSelectedDestinations();
    renderTripMap("", null);
  }

  async function refreshCurrentAuthStatus() {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
      });
      if (response.ok) {
        currentAuthUser = await response.json();
      }
    } catch (error) {
      currentAuthUser = null;
    }
    return currentAuthUser;
  }

  function handleUseCurrentLocation() {
    if (!startLocationInput || !useCurrentLocationBtn) {
      return;
    }
    if (!navigator.geolocation) {
      if (currentLocationStatus) {
        currentLocationStatus.textContent =
          "Browser geolocation is not supported on this device. Please enter your starting location manually.";
      }
      return;
    }

    useCurrentLocationBtn.disabled = true;
    useCurrentLocationBtn.textContent = "Locating...";
    if (currentLocationStatus) {
      currentLocationStatus.textContent = "Requesting your current location...";
    }

    navigator.geolocation.getCurrentPosition(
      function (position) {
        const lat = position.coords.latitude.toFixed(6);
        const lng = position.coords.longitude.toFixed(6);
        startLocationInput.value = lat + ", " + lng;
        clearFieldError(startLocationInput, startLocationError, true);
        clearFormStatus(plannerStatus);
        invalidateSavedTripState();
        if (currentLocationStatus) {
          currentLocationStatus.textContent =
            "Current coordinates loaded (" +
            Math.round(position.coords.accuracy || 0) +
            " m accuracy).";
        }
        useCurrentLocationBtn.disabled = false;
        useCurrentLocationBtn.textContent = "Use My Current Location";
      },
      function (err) {
        let message = "Unable to detect your current location. Enter your starting location manually.";
        if (err && err.code === 1) {
          message = "Location permission was denied. Please enter your starting location manually.";
        } else if (err && err.code === 3) {
          message = "Location request timed out. Please try again or enter your starting location manually.";
        }
        if (currentLocationStatus) {
          currentLocationStatus.textContent = message;
        }
        useCurrentLocationBtn.disabled = false;
        useCurrentLocationBtn.textContent = "Use My Current Location";
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function handleConfirmAndSaveTrip() {
    if (!tripSaveStatus || !confirmSaveTripBtn) {
      return;
    }
    clearFormStatus(tripSaveStatus);

    const startLocationText = startLocationInput.value.trim();
    const selectedPlaces = getSelectedDestinations();

    if (startLocationText.length < 2) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Please enter a valid starting location before saving your trip."
      );
      return;
    }

    if (selectedPlaces.length === 0) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Please select at least one destination before saving your trip."
      );
      return;
    }

    if (!hasCalculatedRoute || !lastCalculatedRoute) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Please calculate your route first before confirming and saving."
      );
      return;
    }

    if (lastCalculatedRoute.source !== "google-maps") {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Demonstration estimates cannot be saved as confirmed trips. Log in and calculate a genuine Google Maps route first."
      );
      return;
    }

    const adminLimitKm = getAdminDistanceLimitKm();
    if (lastCalculatedRoute.totalDistanceKm > adminLimitKm) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Cannot save trip: route distance (" +
          lastCalculatedRoute.totalDistanceKm +
          " km) exceeds the maximum limit of " +
          adminLimitKm +
          " km."
      );
      return;
    }

    const authInfo = await refreshCurrentAuthStatus();
    if (!authInfo || !authInfo.authenticated || authInfo.role !== "user") {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Please log in with a normal user account to confirm and save trips."
      );
      return;
    }

    const stopsPayload = (lastCalculatedRoute.legs || []).map(function (leg) {
      return {
        Place_ID: leg.placeId,
        Distance_From_Previous_Stop: Number(leg.distanceKm) || 0,
      };
    });

    if (
      stopsPayload.length === 0 ||
      stopsPayload.some(function (stop) {
        return !Number.isInteger(stop.Place_ID) || stop.Place_ID <= 0;
      })
    ) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Destination IDs from the database are required to save this trip."
      );
      return;
    }

    const signature = buildTripSignature(
      lastCalculatedStartLocation || startLocationText,
      lastCalculatedRoute
    );
    if (isSavingTrip) {
      return;
    }
    if (lastSavedRouteSignature && lastSavedRouteSignature === signature) {
      showFormStatus(
        tripSaveStatus,
        "success",
        "This calculated trip has already been saved to your account."
      );
      return;
    }

    isSavingTrip = true;
    confirmSaveTripBtn.disabled = true;
    confirmSaveTripBtn.textContent = "Saving Trip...";

    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          Starting_Location: lastCalculatedStartLocation || startLocationText,
          Total_Distance_Km: lastCalculatedRoute.totalDistanceKm,
          Estimated_Time:
            lastCalculatedRoute.estimatedTime ||
            formatDurationMinutes(lastCalculatedRoute.totalMinutes),
          stops: stopsPayload,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await response.json()
        : null;

      if (!response.ok) {
        const errorText =
          (data && data.detail) ||
          "Unable to save trip (server returned HTTP " + response.status + ").";
        showFormStatus(tripSaveStatus, "error", errorText);
        confirmSaveTripBtn.disabled = false;
        confirmSaveTripBtn.textContent = "Confirm & Save Trip";
        return;
      }

      lastSavedRouteSignature = signature;
      lastSavedTripId = data && data.trip ? data.trip.Trip_ID : null;
      const savedStart = lastCalculatedStartLocation || startLocationText;
      savePersistedSavedTrip({
        tripId: lastSavedTripId,
        signature: signature,
        startLocationText: savedStart,
        routeData: lastCalculatedRoute,
      });
      confirmSaveTripBtn.disabled = true;
      confirmSaveTripBtn.textContent = "Trip Saved";
      if (startSavedTripBtn && lastSavedTripId) {
        startSavedTripBtn.hidden = false;
        startSavedTripBtn.disabled = false;
        startSavedTripBtn.textContent = "Start Trip";
      }
      if (viewSavedTripLink) {
        viewSavedTripLink.hidden = false;
      }
      showFormStatus(
        tripSaveStatus,
        "success",
        (lastSavedTripId
          ? "Trip #" + lastSavedTripId + " confirmed and saved! "
          : "") +
          "Saved " +
          stopsPayload.length +
          " stop(s) (" +
          lastCalculatedRoute.totalDistanceKm +
          " km, " +
          (lastCalculatedRoute.estimatedTime ||
            formatDurationMinutes(lastCalculatedRoute.totalMinutes)) +
          "). Click Start Trip to begin navigation."
      );
    } catch (error) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Unable to connect to the server to save your trip."
      );
      confirmSaveTripBtn.disabled = false;
      confirmSaveTripBtn.textContent = "Confirm & Save Trip";
    } finally {
      isSavingTrip = false;
    }
  }

  async function handleStartSavedTrip() {
    if (!startSavedTripBtn || isStartingSavedTrip) {
      return;
    }
    if (!lastSavedTripId) {
      if (tripSaveStatus) {
        showFormStatus(
          tripSaveStatus,
          "error",
          "Please save your trip with Confirm & Save Trip before starting navigation."
        );
      }
      return;
    }
    clearFormStatus(tripSaveStatus);
    isStartingSavedTrip = true;
    startSavedTripBtn.disabled = true;
    startSavedTripBtn.textContent = "Starting Trip...";

    try {
      const response = await fetch("/api/trips/" + lastSavedTripId + "/start", {
        method: "PUT",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await response.json()
        : null;

      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }
      if (!response.ok) {
        showFormStatus(
          tripSaveStatus,
          "error",
          (data && data.detail) || "Unable to start this trip right now."
        );
        startSavedTripBtn.disabled = false;
        startSavedTripBtn.textContent = "Start Trip";
        return;
      }

      const targetUrl =
        (data && data.active_trip_url) ||
        "active-trip.html?trip_id=" + lastSavedTripId;
      window.location.href = targetUrl;
    } catch (error) {
      showFormStatus(
        tripSaveStatus,
        "error",
        "Unable to connect to the server to start your trip."
      );
      startSavedTripBtn.disabled = false;
      startSavedTripBtn.textContent = "Start Trip";
    } finally {
      isStartingSavedTrip = false;
    }
  }

  // Event Listeners
  startLocationInput.addEventListener("input", function () {
    clearFieldError(startLocationInput, startLocationError, false);
    clearFormStatus(plannerStatus);
    invalidateSavedTripState();
  });

  if (useCurrentLocationBtn) {
    useCurrentLocationBtn.addEventListener("click", handleUseCurrentLocation);
  }

  destinationSearchInput.addEventListener("input", function () {
    renderCatalog();
  });

  filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      activeCategory = button.getAttribute("data-category") || "all";
      filterButtons.forEach(function (btn) {
        btn.classList.toggle("active", btn === button);
      });
      renderCatalog();
    });
  });

  calculateRouteBtn.addEventListener("click", runRouteCalculation);
  if (confirmSaveTripBtn) {
    confirmSaveTripBtn.addEventListener("click", handleConfirmAndSaveTrip);
  }
  if (startSavedTripBtn) {
    startSavedTripBtn.addEventListener("click", handleStartSavedTrip);
  }
  resetTripBtn.addEventListener("click", resetTripPlanner);
  summaryResetBtn.addEventListener("click", resetTripPlanner);

  modifyTripBtn.addEventListener("click", function () {
    if (destinationSelectorCard) {
      destinationSelectorCard.scrollIntoView({ behavior: "smooth" });
    }
    destinationSearchInput.focus();
  });

  async function loadPlannerPlacesFromApi() {
    try {
      const response = await fetch("/api/places", {
        method: "GET",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        hasCatalogHydrated = true;
        reconcileSelectedIdsWithCatalog();
        renderCatalog();
        renderSelectedDestinations();
        return;
      }

      const data = await response.json();
      if (
        data &&
        typeof data.max_distance_km === "number" &&
        Number.isFinite(data.max_distance_km) &&
        data.max_distance_km > 0
      ) {
        apiMaxDistanceKm = Math.round(data.max_distance_km);
      }

      if (
        data &&
        data.recommended_trip &&
        Array.isArray(data.recommended_trip.place_names)
      ) {
        activeRecommendedTrip = {
          id: data.recommended_trip.id || DEFAULT_RECOMMENDED_TRIP.id,
          title: data.recommended_trip.title || DEFAULT_RECOMMENDED_TRIP.title,
          subtitle: data.recommended_trip.subtitle || "",
          placeNames: data.recommended_trip.place_names,
        };
      }

      if (data && Array.isArray(data.places) && data.places.length > 0) {
        const mappedApiPlaces = deduplicateCatalog(
          data.places.map(mapApiPlaceToCatalogItem)
        );
        if (mappedApiPlaces.length > 0) {
          activePlannerCatalog = mappedApiPlaces;
        }
      }
    } catch (error) {
      // Retain static fallback catalog and default settings when API is unavailable
    } finally {
      hasCatalogHydrated = true;
      reconcileSelectedIdsWithCatalog();
      updateHeaderBadges();
      renderCatalog();
      renderSelectedDestinations();
      if (
        hasCalculatedRoute &&
        startLocationInput.value.trim() !== "" &&
        getSelectedDestinations().length > 0
      ) {
        runRouteCalculation();
      }
    }
  }

  async function loadBrowserMapConfig() {
    if (!tripMapCanvas || !tripMapFallback || !tripMapStatusTag) {
      return;
    }
    try {
      const response = await fetch("/api/routes/map-config", {
        method: "GET",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        mapsBrowserStatus = "unconfigured";
        renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);
        return;
      }

      const config = await response.json();
      if (!config || !config.enabled || !config.browser_api_key) {
        mapsBrowserMode = "unconfigured";
        mapsBrowserStatus = "unconfigured";
        renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);
        return;
      }

      mapsBrowserMode = config.mode || "browser-key";

      if (
        typeof window.google !== "undefined" &&
        window.google.maps &&
        typeof window.google.maps.Map === "function"
      ) {
        mapsBrowserStatus = "ready";
        renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);
        return;
      }

      mapsBrowserStatus = "loading";
      renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);

      window.gm_authFailure = function () {
        mapsBrowserAuthFailed = true;
        mapsBrowserStatus = "error";
        renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);
      };

      const existingScript = document.getElementById("tripflowGoogleMapsSdk");
      if (!existingScript) {
        const sdkScript = document.createElement("script");
        sdkScript.id = "tripflowGoogleMapsSdk";
        sdkScript.async = true;
        sdkScript.defer = true;
        sdkScript.src =
          "https://maps.googleapis.com/maps/api/js?key=" +
          encodeURIComponent(config.browser_api_key);
        sdkScript.addEventListener("load", function () {
          if (!mapsBrowserAuthFailed) {
            mapsBrowserStatus = "ready";
            updateHeaderBadges();
            renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);
          }
        });
        sdkScript.addEventListener("error", function () {
          mapsBrowserStatus = "error";
          setMapFallbackState(
            "Unable to load Google Maps JavaScript API. Check network connectivity or browser API key configuration.",
            "Map Unavailable",
            true
          );
        });
        document.head.appendChild(sdkScript);
      }
    } catch (error) {
      mapsBrowserStatus = "unconfigured";
      renderTripMap(lastCalculatedStartLocation, lastCalculatedRoute);
    }
  }

  async function restorePersistedSavedTrip() {
    const saved = loadPersistedSavedTrip();
    if (!saved || !saved.tripId || !saved.routeData || !saved.startLocationText) {
      return;
    }
    try {
      const response = await fetch("/api/trips/" + saved.tripId, {
        method: "GET",
        credentials: "same-origin",
      });
      if (!response.ok) {
        savePersistedSavedTrip(null);
        return;
      }
      const data = await response.json();
      const trip = data && data.trip;
      if (!trip || trip.Trip_Status === "Completed") {
        savePersistedSavedTrip(null);
        return;
      }
      if (startLocationInput && !startLocationInput.value.trim()) {
        startLocationInput.value = saved.startLocationText;
      }
      lastSavedTripId = trip.Trip_ID;
      lastSavedRouteSignature = saved.signature || null;
      hasCalculatedRoute = true;
      routeModeBadge.textContent =
        mapsBrowserMode === "demo-key"
          ? "Genuine Google Maps (Demo Key)"
          : "Genuine Google Maps Route";
      renderTripSummary(
        saved.startLocationText,
        getSelectedDestinations(),
        saved.routeData
      );
      if (tripSaveStatus) {
        showFormStatus(
          tripSaveStatus,
          "success",
          "Trip #" +
            trip.Trip_ID +
            " is saved (" +
            trip.Trip_Status +
            "). Click Start Trip or open My Trips."
        );
      }
    } catch (error) {
      // Ignore restore errors when offline
    }
  }

  // Initial render from static fallback, then hydrate from backend APIs
  updateHeaderBadges();
  renderCatalog();
  renderSelectedDestinations();
  renderTripMap("", null);
  refreshCurrentAuthStatus();
  loadBrowserMapConfig();
  loadPlannerPlacesFromApi().then(restorePersistedSavedTrip);
}

/* ---------------------------------------------------------
   Destination Exploration Page (explore.html)
   Displays 4 sections:
   1. Recommended Trips – Manache 5 Ganpati Darshan
   2. Explore Pune
   3. Explore Maharashtra
   4. Explore India
   --------------------------------------------------------- */
const exploreRecommendedGrid = document.getElementById("exploreRecommendedGrid");

if (exploreRecommendedGrid) {
  let activeExploreCatalog = TRIPFLOW_CATALOG.slice();
  let recommendedTripConfig = DEFAULT_RECOMMENDED_TRIP;
  const exploreRecommendedSection = document.getElementById(
    "exploreRecommendedSection"
  );
  const recommendedTripBanner = document.getElementById(
    "recommendedTripBanner"
  );
  const recommendedTripTitle = document.getElementById("recommendedTripTitle");
  const recommendedTripSubtitle = document.getElementById(
    "recommendedTripSubtitle"
  );
  const recommendedTripOrderList = document.getElementById(
    "recommendedTripOrderList"
  );
  const addRecommendedTripBtn = document.getElementById(
    "addRecommendedTripBtn"
  );

  const explorePuneSection = document.getElementById("explorePuneSection");
  const explorePuneGrid = document.getElementById("explorePuneGrid");
  const exploreMaharashtraSection = document.getElementById(
    "exploreMaharashtraSection"
  );
  const exploreMaharashtraGrid = document.getElementById(
    "exploreMaharashtraGrid"
  );
  const exploreIndiaSection = document.getElementById("exploreIndiaSection");
  const exploreIndiaGrid = document.getElementById("exploreIndiaGrid");

  const exploreSearchInput = document.getElementById("exploreSearchInput");
  const exploreEmptyMessage = document.getElementById("exploreEmptyMessage");
  const exploreSelectedList = document.getElementById("exploreSelectedList");
  const exploreSelectedCount = document.getElementById("exploreSelectedCount");
  const exploreDuplicateNotice = document.getElementById(
    "exploreDuplicateNotice"
  );

  function findExplorePlace(placeId) {
    return activeExploreCatalog.find(function (item) {
      return item.id === placeId;
    });
  }

  // Initialize from ?place= (homepage click) or sessionStorage
  const urlParams = new URLSearchParams(window.location.search);
  const preselectedSlug = urlParams.get("place");
  let exploreSelectedIds = [];

  if (preselectedSlug) {
    const matchedPlace = findExplorePlace(preselectedSlug);
    if (matchedPlace) {
      exploreSelectedIds = [matchedPlace.id];
      saveStoredSelectedPlaceIds(exploreSelectedIds);
    }
  } else {
    exploreSelectedIds = loadStoredSelectedPlaceIds();
  }

  function renderRecommendedTripBanner(recommendedPlaces) {
    recommendedTripTitle.textContent = recommendedTripConfig.title;
    recommendedTripSubtitle.textContent = recommendedTripConfig.subtitle;
    recommendedTripOrderList.textContent = "";

    recommendedPlaces.forEach(function (place, index) {
      const li = document.createElement("li");
      li.className = "recommended-stop-pill";
      li.textContent = index + 1 + ". " + place.name;
      recommendedTripOrderList.appendChild(li);
    });

    const allSelected =
      recommendedPlaces.length > 0 &&
      recommendedPlaces.every(function (place) {
        return exploreSelectedIds.indexOf(place.id) !== -1;
      });

    const isManacheTrip =
      recommendedTripConfig.title.toLowerCase().indexOf("manache 5") !== -1;
    addRecommendedTripBtn.disabled = allSelected;
    addRecommendedTripBtn.classList.toggle("added", allSelected);
    if (isManacheTrip) {
      addRecommendedTripBtn.textContent = allSelected
        ? "Manache 5 Trip Added"
        : "Add Manache 5 Trip";
    } else {
      addRecommendedTripBtn.textContent = allSelected
        ? "Recommended Trip Added"
        : "Add Recommended Trip";
    }
  }

  function addPlaceToExploreTrip(placeId) {
    const place = findExplorePlace(placeId);
    if (!place) {
      return;
    }

    if (exploreSelectedIds.indexOf(place.id) !== -1) {
      exploreDuplicateNotice.textContent =
        place.name + " is already added to your trip.";
      return;
    }

    exploreSelectedIds.push(place.id);
    saveStoredSelectedPlaceIds(exploreSelectedIds);
    exploreDuplicateNotice.textContent = "";
    renderExploreSections();
    renderExploreSelectedPlaces();
  }

  function addFullRecommendedTrip() {
    const recommendedPlaces = getRecommendedTripPlaces(
      recommendedTripConfig,
      activeExploreCatalog
    );
    let addedCount = 0;

    recommendedPlaces.forEach(function (place) {
      if (exploreSelectedIds.indexOf(place.id) === -1) {
        exploreSelectedIds.push(place.id);
        addedCount += 1;
      }
    });

    saveStoredSelectedPlaceIds(exploreSelectedIds);

    if (addedCount === 0) {
      exploreDuplicateNotice.textContent =
        recommendedTripConfig.title + " places are already in your trip.";
    } else {
      exploreDuplicateNotice.textContent =
        "Added " +
        recommendedTripConfig.title +
        " in traditional order (1 to " +
        recommendedPlaces.length +
        ").";
    }

    renderExploreSections();
    renderExploreSelectedPlaces();
  }

  function removePlaceFromExploreTrip(placeId) {
    exploreSelectedIds = exploreSelectedIds.filter(function (id) {
      return id !== placeId;
    });
    saveStoredSelectedPlaceIds(exploreSelectedIds);
    exploreDuplicateNotice.textContent = "";
    renderExploreSections();
    renderExploreSelectedPlaces();
  }

  function buildExploreCard(place, orderLabel) {
    const isAdded = exploreSelectedIds.indexOf(place.id) !== -1;

    const card = document.createElement("article");
    card.className = "destination-card";

    const imageWrap = document.createElement("div");
    imageWrap.className = "destination-image-wrap";

    const img = document.createElement("img");
    img.className = "destination-image";
    applyImageWithFallback(img, place.image, place.alt, place.category);
    imageWrap.appendChild(img);

    const body = document.createElement("div");
    body.className = "destination-body";

    const badge = document.createElement("span");
    badge.className =
      "destination-type " +
      (place.category === "Religious" ? "type-religious" : "type-tourist");
    badge.textContent = orderLabel
      ? orderLabel + " • " + place.category
      : place.category;

    const title = document.createElement("h3");
    title.className = "destination-name";
    title.textContent = place.name;

    const addressLine = document.createElement("p");
    addressLine.className = "explore-card-address";
    addressLine.textContent = place.city;

    const desc = document.createElement("p");
    desc.className = "destination-desc";
    desc.textContent = place.description;

    const actionWrap = document.createElement("div");
    actionWrap.className = "explore-card-action";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className =
      "btn btn-primary explore-add-btn" + (isAdded ? " added" : "");
    addBtn.textContent = isAdded ? "Added to Trip" : "Add Place to Your Trip";
    addBtn.disabled = isAdded;
    addBtn.addEventListener("click", function () {
      addPlaceToExploreTrip(place.id);
    });

    actionWrap.appendChild(addBtn);
    body.appendChild(badge);
    body.appendChild(title);
    body.appendChild(addressLine);
    body.appendChild(desc);
    body.appendChild(actionWrap);

    card.appendChild(imageWrap);
    card.appendChild(body);
    return card;
  }

  function matchesExploreSearch(place, searchTerm) {
    if (searchTerm === "") {
      return true;
    }
    return (
      place.name.toLowerCase().includes(searchTerm) ||
      place.city.toLowerCase().includes(searchTerm) ||
      place.address.toLowerCase().includes(searchTerm)
    );
  }

  function renderSectionGrid(sectionEl, gridEl, places, isRecommended) {
    gridEl.textContent = "";
    if (places.length === 0) {
      sectionEl.hidden = true;
      return;
    }
    sectionEl.hidden = false;
    places.forEach(function (place, index) {
      const orderLabel = isRecommended ? "Stop " + (index + 1) : "";
      gridEl.appendChild(buildExploreCard(place, orderLabel));
    });
  }

  function renderExploreSections() {
    const searchTerm = exploreSearchInput.value.trim().toLowerCase();

    // 1. Recommended places in exact traditional order
    const allRecommended = getRecommendedTripPlaces(
      recommendedTripConfig,
      activeExploreCatalog
    );
    renderRecommendedTripBanner(allRecommended);

    const filteredRecommended = allRecommended.filter(function (place) {
      return matchesExploreSearch(place, searchTerm);
    });
    if (recommendedTripBanner) {
      recommendedTripBanner.hidden =
        searchTerm !== "" && filteredRecommended.length === 0;
    }
    renderSectionGrid(
      exploreRecommendedSection,
      exploreRecommendedGrid,
      filteredRecommended,
      true
    );

    // 2. Pune, 3. Maharashtra, 4. All-India
    const punePlaces = [];
    const maharashtraPlaces = [];
    const indiaPlaces = [];

    activeExploreCatalog.forEach(function (place) {
      if (!matchesExploreSearch(place, searchTerm)) {
        return;
      }
      const region = getDestinationRegion(place, recommendedTripConfig);
      if (region === "pune") {
        punePlaces.push(place);
      } else if (region === "maharashtra") {
        maharashtraPlaces.push(place);
      } else if (region === "india") {
        indiaPlaces.push(place);
      }
    });

    renderSectionGrid(explorePuneSection, explorePuneGrid, punePlaces, false);
    renderSectionGrid(
      exploreMaharashtraSection,
      exploreMaharashtraGrid,
      maharashtraPlaces,
      false
    );
    renderSectionGrid(exploreIndiaSection, exploreIndiaGrid, indiaPlaces, false);

    const totalVisible =
      filteredRecommended.length +
      punePlaces.length +
      maharashtraPlaces.length +
      indiaPlaces.length;

    exploreEmptyMessage.hidden = totalVisible > 0;
  }

  function renderExploreSelectedPlaces() {
    exploreSelectedCount.textContent = exploreSelectedIds.length + " selected";
    exploreSelectedList.textContent = "";

    if (exploreSelectedIds.length === 0) {
      const emptyItem = document.createElement("li");
      emptyItem.className = "selected-empty";
      emptyItem.textContent =
        'No places selected yet. Click "Add Manache 5 Trip" or "Add Place to Your Trip" above.';
      exploreSelectedList.appendChild(emptyItem);
      return;
    }

    exploreSelectedIds.forEach(function (id, index) {
      const place = findExplorePlace(id);
      if (!place) {
        return;
      }

      const item = document.createElement("li");
      item.className = "selected-place-item";

      const info = document.createElement("div");
      info.className = "selected-place-info";

      const stopNum = document.createElement("span");
      stopNum.className = "stop-number";
      stopNum.textContent = String(index + 1);

      const nameSpan = document.createElement("span");
      nameSpan.className = "selected-place-name";
      nameSpan.textContent = place.name;

      const badge = document.createElement("span");
      badge.className =
        "destination-type " +
        (place.category === "Religious" ? "type-religious" : "type-tourist");
      badge.textContent = place.category;

      info.appendChild(stopNum);
      info.appendChild(nameSpan);
      info.appendChild(badge);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-stop-btn";
      removeBtn.textContent = "Remove";
      removeBtn.setAttribute("aria-label", "Remove " + place.name);
      removeBtn.addEventListener("click", function () {
        removePlaceFromExploreTrip(place.id);
      });

      item.appendChild(info);
      item.appendChild(removeBtn);
      exploreSelectedList.appendChild(item);
    });
  }

  async function loadExplorePlacesFromApi() {
    try {
      const response = await fetch("/api/places", {
        method: "GET",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        return;
      }

      const data = await response.json();
      if (!data || !Array.isArray(data.places) || data.places.length === 0) {
        return;
      }

      activeExploreCatalog = deduplicateCatalog(
        data.places.map(mapApiPlaceToCatalogItem)
      );

      if (
        data.recommended_trip &&
        Array.isArray(data.recommended_trip.place_names)
      ) {
        recommendedTripConfig = {
          id: data.recommended_trip.id || DEFAULT_RECOMMENDED_TRIP.id,
          title: data.recommended_trip.title || DEFAULT_RECOMMENDED_TRIP.title,
          subtitle: data.recommended_trip.subtitle || "",
          placeNames: data.recommended_trip.place_names,
        };
      }

      if (preselectedSlug && exploreSelectedIds.length === 0) {
        const matched = findExplorePlace(preselectedSlug);
        if (matched) {
          exploreSelectedIds = [matched.id];
          saveStoredSelectedPlaceIds(exploreSelectedIds);
        }
      }

      renderExploreSections();
      renderExploreSelectedPlaces();
    } catch (error) {
      // Keep static fallback catalog if backend API is unavailable
    }
  }

  addRecommendedTripBtn.addEventListener("click", addFullRecommendedTrip);
  exploreSearchInput.addEventListener("input", renderExploreSections);

  // Initial render from static fallback, then hydrate from GET /api/places
  renderExploreSections();
  renderExploreSelectedPlaces();
  loadExplorePlacesFromApi();
}

// Graceful fallback for static homepage destination and hero images
document.querySelectorAll("img.destination-image, img.hero-photo").forEach(function (imgEl) {
  if (imgEl.dataset.fallbackWired === "1") {
    return;
  }
  imgEl.dataset.fallbackWired = "1";

  const card = imgEl.closest(".destination-card");
  const typeBadge = card ? card.querySelector(".destination-type") : null;
  const category =
    typeBadge && typeBadge.textContent.trim().toLowerCase() === "religious"
      ? "Religious"
      : "Tourist";
  const fallbackUrl = getFallbackImageForCategory(category);

  function applyStaticFallback() {
    if (imgEl.dataset.fallbackApplied === "1") {
      return;
    }
    imgEl.dataset.fallbackApplied = "1";
    imgEl.src = fallbackUrl;
  }

  imgEl.addEventListener("error", applyStaticFallback);
  if (imgEl.complete && imgEl.naturalWidth === 0) {
    applyStaticFallback();
  }
});
