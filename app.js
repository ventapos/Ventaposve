// app.js

document.addEventListener('DOMContentLoaded', () => {
    // Escucha el evento de login
    document.getElementById('login-module').addEventListener('submit', handleLogin);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    // Intentar inicializar la app y el usuario admin
    initializeApp();
});

async function initializeApp() {
    // Crear el usuario 'admin' la primera vez si no existe
    await createAdminUserIfNotExist();
    // Cargar la configuración básica (tasa, nombre negocio)
    await loadAppConfig();
}

/**
 * Crea el usuario administrador supremo si no existe en la DB.
 * Usuario: admin, Clave: 1234
 */
async function createAdminUserIfNotExist() {
    const adminRef = db.collection('usuarios').doc('admin');
    const doc = await adminRef.get();

    if (!doc.exists) {
        const adminData = {
            username: 'admin',
            password: '1234', // ¡CAMBIAR EN ADMINISTRACIÓN!
            nombre: 'Administrador Supremo',
            role: 'Supremo',
            permissions: Object.keys(SECTIONS).reduce((acc, key) => ({ ...acc, [key]: true }), {}),
            activo: true
        };
        await adminRef.set(adminData);
        console.log("Usuario 'admin' creado. Clave inicial: 1234");
    }
}

/**
 * Carga la tasa de cambio y el nombre del negocio.
 */
async function loadAppConfig() {
    try {
        const configDoc = await db.collection('configuracion').doc('general').get();
        if (configDoc.exists) {
            const config = configDoc.data();
            dailyRate = config.tasaCambio?.usd_vef || 36.5; // Valor por defecto
            const businessName = config.negocio?.nombre || 'Mi Negocio POS';
            
            document.getElementById('current-rate').textContent = dailyRate.toFixed(2);
            document.getElementById('nombre-negocio').textContent = businessName;
        } else {
             // Crear la configuración inicial si no existe
             await db.collection('configuracion').doc('general').set({
                 tasaCambio: { usd_vef: 36.5 },
                 negocio: { nombre: 'Mi Negocio POS' },
                 contador: { factura: 1 }
             });
             dailyRate = 36.5;
        }
    } catch (error) {
        console.error("Error al cargar la configuración inicial:", error);
    }
}

/**
 * Maneja el inicio de sesión.
 */
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const errorElement = document.getElementById('login-error');
    errorElement.textContent = '';

    try {
        // Buscar usuario por 'username'. Usamos una consulta porque el ID del Doc no siempre es el username.
        const userSnapshot = await db.collection('usuarios').where('username', '==', username).where('activo', '==', true).limit(1).get();

        if (userSnapshot.empty) {
            errorElement.textContent = 'Usuario o clave incorrectos o inactivo.';
            return;
        }

        const userDoc = userSnapshot.docs[0];
        const userData = userDoc.data();

        // Validar Clave (Usar Hashing real en producción)
        if (userData.password !== password) {
            errorElement.textContent = 'Usuario o clave incorrectos.';
            return;
        }

        // --- LOGIN EXITOSO ---
        currentUser = { uid: userDoc.id, ...userData };
        userPermissions = userData.permissions || {};

        document.getElementById('current-user').textContent = currentUser.nombre;
        document.getElementById('user-role').textContent = currentUser.role;

        setupNavigation();
        document.getElementById('login-form').style.display = 'none';
        document.getElementById('main-app').style.display = 'block';

        // 1. Verificar si tiene caja abierta pendiente
        currentCajaID = await checkPendingOpenCaja(currentUser.uid);

        // 2. Redirigir a la sección de caja si no hay una abierta, o a Ventas si ya está activa.
        if (!currentCajaID && userPermissions['Caja Diaria']) {
             showSection('caja-diaria-section');
             // Cargar el HTML del módulo de caja (Lógica de Apertura)
             loadModuleContent('caja-diaria'); 
        } else if (currentCajaID && userPermissions['Ventas']) {
             showSection('ventas-section');
             // Cargar el HTML del módulo de ventas
             loadModuleContent('ventas'); 
        } else {
             // Si tiene acceso a otra cosa, mostrar la primera que tenga
             const firstSection = Object.entries(userPermissions).find(([key, hasAccess]) => hasAccess);
             if (firstSection) {
                 showSection(SECTIONS[firstSection[0]]);
                 loadModuleContent(firstSection[0].toLowerCase().replace(/[^a-z0-9]/g, ''));
             } else {
                 alert("No tienes permisos para acceder a ninguna sección.");
                 handleLogout();
             }
        }

    } catch (error) {
        console.error("Error de login:", error);
        errorElement.textContent = 'Error interno del sistema.';
    }
}

/**
 * Verifica si el usuario tiene una caja abierta pendiente.
 */
async function checkPendingOpenCaja(uid) {
    try {
        const snapshot = await db.collection('caja_diaria')
            .where('cajeroUID', '==', uid)
            .where('estado', '==', 'Abierta')
            .limit(1)
            .get();

        if (!snapshot.empty) {
            return snapshot.docs[0].id;
        }
        return null;
    } catch (error) {
        console.error("Error al verificar caja abierta:", error);
        return null;
    }
}

/**
 * Configura la barra de navegación según los permisos del usuario.
 */
function setupNavigation() {
    const ul = document.getElementById('navbar').querySelector('ul');
    ul.innerHTML = ''; // Limpiar

    Object.entries(userPermissions).forEach(([sectionName, hasAccess]) => {
        const sectionId = SECTIONS[sectionName];
        if (hasAccess && sectionId) {
            const li = document.createElement('li');
            const moduleName = sectionName.toLowerCase().replace(/[^a-z0-9]/g, ''); // ej. 'Historial de Ventas' -> 'historialdeventas'
            li.innerHTML = `<li><a href="#" data-section="${sectionId}" data-module="${moduleName}" onclick="handleNavigationClick(this)">${sectionName}</a></li>`;
            ul.appendChild(li);
        }
    });
}

/**
 * Muestra la sección y carga su contenido (llamado desde el click del nav).
 */
function handleNavigationClick(element) {
    const sectionId = element.getAttribute('data-section');
    const moduleName = element.getAttribute('data-module');

    showSection(sectionId);
    loadModuleContent(moduleName);

    // Actualizar clase activa del nav
    document.querySelectorAll('#navbar a').forEach(a => a.classList.remove('active-nav'));
    element.classList.add('active-nav');
}

/**
 * Alterna la visibilidad de las secciones.
 */
function showSection(sectionId) {
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active-section');
    });
    const section = document.getElementById(sectionId);
    if (section) {
        section.classList.add('active-section');
    }
}

/**
 * Carga el HTML y llama a la función de inicialización de cada módulo.
 * NOTA: Esta función asume que tienes un script cargado (ej. ventas.js) con una función de inicialización (ej. initVentasModule).
 */
function loadModuleContent(moduleName) {
    const contentDiv = document.getElementById(`${moduleName}-content`);
    if (!contentDiv) return;

    // Lógica para cargar el HTML de un módulo (simulación)
    // En un proyecto real, usarías Fetch o un framework para esto.
    
    // Simulación: Inyectar el HTML y llamar a la función de inicialización
    const initFunctionName = `init${moduleName.charAt(0).toUpperCase() + moduleName.slice(1)}Module`;

    // Por ejemplo, si el módulo es 'ventas', llama a initVentasModule()
    if (typeof window[initFunctionName] === 'function') {
        window[initFunctionName](contentDiv);
    } else {
        contentDiv.innerHTML = `<h3>Módulo ${moduleName.toUpperCase()}</h3><p>Contenido del módulo ${moduleName}.</p>`;
    }
}

/**
 * Cierra la sesión y limpia el estado global.
 */
function handleLogout() {
    // Si la caja está abierta, forzar cierre (o alertar)
    if (currentCajaID) {
        // En un sistema real, el cajero NO debería poder cerrar sesión sin cerrar caja primero
        alert("¡Advertencia! Debe realizar el Cierre de Caja antes de cerrar sesión.");
        showSection('caja-diaria-section');
        loadModuleContent('caja-diaria'); 
        return;
    }

    currentUser = null;
    userPermissions = {};
    currentCajaID = null;

    document.getElementById('main-app').style.display = 'none';
    document.getElementById('login-form').style.display = 'block';
    document.getElementById('login-module').reset();
    document.getElementById('login-error').textContent = 'Sesión cerrada.';
    document.getElementById('navbar').querySelector('ul').innerHTML = ''; // Limpiar nav
    showSection('caja-diaria-section'); // Ocultar todas las secciones al salir
}

// Para que los módulos puedan acceder a las funciones y variables
window.db = db;
window.dailyRate = dailyRate;
window.currentUser = currentUser;
window.currentCajaID = currentCajaID;
window.convertUSDToVEF = convertUSDToVEF;
window.convertVEFToUSD = convertVEFToUSD;
window.showSection = showSection;