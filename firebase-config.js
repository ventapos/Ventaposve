// firebase-config.js

const firebaseConfig = {
  apiKey: "AIzaSyA46bCmRgSPuIvb0h1JIQwFKiXYaX0o_DQ",
  authDomain: "sistemapos-6c6fd.firebaseapp.com",
  projectId: "sistemapos-6c6fd",
  storageBucket: "sistemapos-6c6fd.firebasestorage.app",
  messagingSenderId: "68604478852",
  appId: "1:68604478852:web:c861b5c21897cf665ac9d1"
};

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);

// Exportar la instancia de Firestore para usarla globalmente
const db = firebase.firestore();

// Variables Globales de Estado
let dailyRate = 0;
let currentUser = null;
let userPermissions = {};
let currentCajaID = null; // ID de la caja abierta actualmente

// Constantes de las Secciones
const SECTIONS = {
    'Ventas': 'ventas-section',
    'Ver Precio': 'ver-precio-section',
    'Inventario': 'inventario-section',
    'Compras': 'compras-section',
    'Combos': 'combos-section',
    'Clientes': 'clientes-section',
    'Etiquetas': 'etiquetas-section',
    'Cupones': 'cupones-section',
    'Premios': 'premios-section',
    'CXC / CXP': 'cxc-cxp-section',
    'Historial de Ventas': 'historial-ventas-section',
    'Reportes': 'reportes-section',
    'Nómina': 'nomina-section',
    'Administración': 'administracion-section',
    'Movimientos de Caja': 'movimientos-caja-section',
    'Caja Diaria': 'caja-diaria-section' // Módulo de Apertura/Cierre
};

// Exportar funciones de utilidad multimoneda
function convertUSDToVEF(amountUSD) {
    return parseFloat(amountUSD * dailyRate).toFixed(2);
}

function convertVEFToUSD(amountVEF) {
    return parseFloat(amountVEF / dailyRate).toFixed(2);
}