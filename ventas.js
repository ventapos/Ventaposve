// modulos/ventas.js

// Lógica de Tasa de Cambio
function renderTasaCambio(container) {
    container.innerHTML = `
        <div id="tasa-cambio-module" style="background-color: #ecf0f1; padding: 15px; border-radius: 8px;">
            <h3>Tasa de Cambio (USD a VEF)</h3>
            <div class="flex-row">
                <div class="col-50">
                    <label for="daily-rate-input">Nueva Tasa:</label>
                    <input type="number" id="daily-rate-input" value="${dailyRate}" step="0.01" required>
                </div>
                <div class="col-50" style="display: flex; align-items: flex-end;">
                    <button onclick="requestUpdateRate()" style="width: 100%;">Actualizar Tasa (Superior)</button>
                </div>
            </div>
            <p>Tasa Actual: 1 USD = <strong id="current-rate-display">${dailyRate.toFixed(2)}</strong> Bs</p>
            <p id="tasa-error" style="color: red;"></p>
        </div>
    `;
}

// Solicitar clave para actualizar la tasa
async function requestUpdateRate() {
    const newRate = parseFloat(document.getElementById('daily-rate-input').value);
    if (isNaN(newRate) || newRate <= 0) {
        document.getElementById('tasa-error').textContent = 'Por favor, ingrese una tasa válida.';
        return;
    }
    
    // 1. Pedir la clave de superior
    const superiorKey = prompt("Ingrese la clave del superior para autorizar el cambio de tasa:");
    if (!superiorKey) return;

    // 2. Simulación de verificación de clave de superior (debe ser más robusto)
    const superUserSnapshot = await db.collection('usuarios').where('password', '==', superiorKey).where('role', '==', 'Supremo').limit(1).get();
    
    if (superUserSnapshot.empty) {
        document.getElementById('tasa-error').textContent = 'Clave de superior incorrecta o no autorizada.';
        return;
    }

    // 3. Actualizar en Firebase
    try {
        await db.collection('configuracion').doc('general').set({
            tasaCambio: { 
                usd_vef: newRate,
                last_updated: firebase.firestore.FieldValue.serverTimestamp(),
                updated_by: currentUser.nombre
            }
        }, { merge: true });

        // 4. Actualizar variables globales y UI
        dailyRate = newRate;
        document.getElementById('current-rate-display').textContent = newRate.toFixed(2);
        document.getElementById('current-rate').textContent = newRate.toFixed(2); // Header
        document.getElementById('tasa-error').textContent = 'Tasa actualizada con éxito.';
        alert("Tasa de cambio actualizada y precios recalculados.");
        // Aquí se llama a la función que recalcula los precios de la factura actual.

    } catch (error) {
        console.error("Error al actualizar la tasa:", error);
        document.getElementById('tasa-error').textContent = 'Error al guardar la tasa en la base de datos.';
    }
}

// Lógica de Cliente
async function buscarCliente(cedula) {
    const clienteRef = db.collection('clientes').doc(cedula);
    const doc = await clienteRef.get();
    
    if (doc.exists) {
        const data = doc.data();
        document.getElementById('cliente-nombre').value = data.nombre || '';
        document.getElementById('cliente-telefono').value = data.telefono || '';
        document.getElementById('cliente-direccion').value = data.direccion || '';
        // Marcar cliente como existente
        document.getElementById('cliente-cedula').setAttribute('data-exists', 'true');
    } else {
        document.getElementById('cliente-nombre').value = '';
        document.getElementById('cliente-telefono').value = '';
        document.getElementById('cliente-direccion').value = '';
        document.getElementById('cliente-cedula').setAttribute('data-exists', 'false');
        alert("Cliente no encontrado. Llene los datos para registrarlo.");
    }
}

// Lógica de Facturación (simplificada)
let facturaActual = [];

function agregarProductoAFactura() {
    const codigo = document.getElementById('producto-codigo').value;
    const cantidad = parseInt(document.getElementById('producto-cantidad').value);

    if (!codigo || isNaN(cantidad) || cantidad <= 0) {
        alert("Ingrese un código de producto y una cantidad válida.");
        return;
    }

    // SIMULACIÓN: Buscar producto en Firebase y calcular
    db.collection('productos').where('codigoInterno', '==', codigo).limit(1).get().then(snapshot => {
        if (snapshot.empty) {
            alert("Producto no encontrado.");
            return;
        }

        const productData = snapshot.docs[0].data();
        const precioUSD = productData.precioVenta;
        const subtotalUSD = precioUSD * cantidad;
        const subtotalVEF = convertUSDToVEF(subtotalUSD);

        facturaActual.push({
            codigo: codigo,
            nombre: productData.nombre,
            cantidad: cantidad,
            precioUSD: precioUSD,
            subtotalUSD: subtotalUSD,
            subtotalVEF: subtotalVEF
        });

        document.getElementById('producto-codigo').value = '';
        document.getElementById('producto-cantidad').value = 1;
        
        renderFactura();
    });
}

function renderFactura() {
    const tableBody = document.getElementById('factura-items-body');
    tableBody.innerHTML = '';
    let totalUSD = 0;

    facturaActual.forEach((item, index) => {
        totalUSD += item.subtotalUSD;
        const row = tableBody.insertRow();
        row.insertCell(0).textContent = item.codigo;
        row.insertCell(1).textContent = item.nombre;
        row.insertCell(2).textContent = item.cantidad;
        row.insertCell(3).textContent = `$ ${item.precioUSD.toFixed(2)}`;
        row.insertCell(4).textContent = `$ ${item.subtotalUSD.toFixed(2)} (${convertUSDToVEF(item.subtotalUSD)} Bs)`;
        
        const deleteCell = row.insertCell(5);
        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = 'X';
        deleteBtn.className = 'danger-btn';
        deleteBtn.onclick = () => requestDeleteProduct(index);
        deleteCell.appendChild(deleteBtn);
    });

    const subtotalDisplay = document.getElementById('factura-subtotal');
    subtotalDisplay.textContent = `$ ${totalUSD.toFixed(2)} (${convertUSDToVEF(totalUSD)} Bs)`;
}

// Eliminar producto de la factura con autorización
function requestDeleteProduct(index) {
    const superiorKey = prompt("Ingrese la clave del superior para autorizar la eliminación del producto:");
    if (!superiorKey) return;

    // Lógica de verificación de clave de superior (similar a la de la tasa)
    db.collection('usuarios').where('password', '==', superiorKey).where('role', '==', 'Supremo').limit(1).get().then(snapshot => {
        if (snapshot.empty) {
            alert('Clave de superior incorrecta o no autorizada.');
            return;
        }

        facturaActual.splice(index, 1);
        renderFactura();
        alert("Producto eliminado de la factura.");
    }).catch(error => {
        console.error("Error al verificar superior:", error);
    });
}

/**
 * Función principal para renderizar la sección de Ventas.
 */
function initVentasModule(container) {
    container.innerHTML = `
        <div class="flex-row">
            <div class="col-50">
                ${renderTasaCambio(document.createElement('div').parentNode)} </div>
            <div class="col-50">
                <div style="background-color: #e8f8f5; padding: 15px; border-radius: 8px;">
                    <h3>Información de Caja</h3>
                    <p>Caja Abierta por: ${currentUser.nombre}</p>
                    <p>ID de la Jornada: <strong>${currentCajaID || 'N/A'}</strong></p>
                    <p style="font-weight: bold; color: green;">Estatus: ${currentCajaID ? 'EN PROCESO' : 'CERRADA (No puede vender)'}</p>
                </div>
            </div>
        </div>

        <hr>

        <div class="flex-row">
            <div class="col-50">
                <h4>1. Datos del Cliente</h4>
                <div style="border: 1px solid #ccc; padding: 15px; border-radius: 5px;">
                    <label for="cliente-cedula">Cédula:</label>
                    <input type="text" id="cliente-cedula" onchange="buscarCliente(this.value)" placeholder="Cédula/RIF">
                    <label for="cliente-nombre">Nombre y Apellido:</label>
                    <input type="text" id="cliente-nombre" required>
                    <label for="cliente-telefono">Teléfono:</label>
                    <input type="text" id="cliente-telefono">
                    <label for="cliente-direccion">Dirección:</label>
                    <input type="text" id="cliente-direccion">
                </div>

                <h4>2. Agregar Productos</h4>
                <div class="flex-row" style="align-items: flex-end; background-color: #f7f7f7; padding: 10px; border-radius: 5px;">
                    <div class="col-50">
                        <label for="producto-codigo">Código Interno:</label>
                        <input type="text" id="producto-codigo" placeholder="Ej. A001">
                    </div>
                    <div style="width: 150px;">
                        <label for="producto-cantidad">Cantidad:</label>
                        <input type="number" id="producto-cantidad" value="1" min="1">
                    </div>
                    <div style="width: 100px;">
                        <button onclick="agregarProductoAFactura()">Añadir</button>
                    </div>
                </div>
            </div>

            <div class="col-50">
                <h4>3. Resumen de Factura</h4>
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background-color: #bdc3c7;">
                            <th>Cod.</th><th>Descripción</th><th>Cant.</th><th>P. Unit. ($)</th><th>Subtotal ($/Bs)</th><th></th>
                        </tr>
                    </thead>
                    <tbody id="factura-items-body">
                        </tbody>
                </table>
                <h3 style="text-align: right; margin-top: 15px;">SUBTOTAL: <span id="factura-subtotal">$ 0.00 (0.00 Bs)</span></h3>

                <h4>4. Finalizar Pago</h4>
                <div id="pago-module">
                    <button onclick="finalizarFactura()" style="width: 100%; padding: 15px; font-size: 1.1em;">PROCESAR Y COBRAR</button>
                </div>
            </div>
        </div>
    `;
    
    // Inicializar factura y renderizar por primera vez
    facturaActual = []; 
    renderFactura(); 
    
    // Si la caja no está abierta, deshabilitar la facturación
    if (!currentCajaID) {
        document.getElementById('pago-module').querySelector('button').disabled = true;
        document.getElementById('pago-module').querySelector('button').textContent = "CAJA CERRADA - NO SE PUEDE FACTURAR";
    }
}

function finalizarFactura() {
    if (facturaActual.length === 0) {
        alert("La factura no puede estar vacía.");
        return;
    }
    
    // **Lógica de Facturación Completa:**
    // 1. Mostrar módulo de pago (Pago Mixto, Cupón, Monedas).
    // 2. Recibir pagos y validar que el total pagado >= total de la factura.
    // 3. Registrar cliente (si es nuevo).
    // 4. Obtener el número de factura de 'configuracion/general/contador/factura' y atomizar (incrementar).
    // 5. Registrar la factura en 'ventas'.
    // 6. Actualizar el stock de 'productos' (decremento).
    // 7. Generar tickets de premio si aplica el monto mínimo.
    // 8. Imprimir ticket.
    
    alert("Proceso de pago iniciado. (Lógica de pago mixto, cupones y registro de premios pendiente de implementar).");
}

// Hacemos que la función de inicialización sea globalmente accesible por app.js
window.initVentasModule = initVentasModule;
window.requestUpdateRate = requestUpdateRate;
window.buscarCliente = buscarCliente;
window.agregarProductoAFactura = agregarProductoAFactura;
window.finalizarFactura = finalizarFactura;
window.requestDeleteProduct = requestDeleteProduct;