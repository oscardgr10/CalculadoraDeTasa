
        /**
         * Lógica principal de la calculadora y conversión de divisas, incluyendo el módulo de cálculo de margen.
         */
        document.addEventListener('DOMContentLoaded', () => {
            // --- DOM Elements ---
            const fromCurrencyDisplay = document.getElementById('from-currency-display');
            const toCurrencyDisplay = document.getElementById('to-currency-display');
            const calculationHistory = document.getElementById('calculation-history');
            const rateInput = document.getElementById('rate-input');
            const saveRateBtn = document.getElementById('save-rate-btn');
            const fromCurrencyLabel = document.getElementById('from-currency-label');
            const toCurrencyLabel = document.getElementById('to-currency-label');
            const rateLabelFrom = document.getElementById('rate-label-from');
            const rateLabelTo = document.getElementById('rate-label-to');
            const swapBtn = document.getElementById('swap-btn');
            const keypadBtns = document.querySelectorAll('.keypad-btn');
            const toast = document.getElementById('toast');
            const restoreRateBtn = document.getElementById('restore-rate-btn'); 
            const percentageDisplay = document.getElementById('rate-percentage-display');
            const rateDateDisplay = document.getElementById('rate-date-display'); 
            
            // Sidebar/Menu Elements
            const menuBtn = document.getElementById('menu-btn');
            const sidebar = document.getElementById('sidebar');
            const closeSidebarBtn = document.getElementById('close-sidebar-btn');
            const overlay = document.getElementById('overlay');

            // Profit Calculator Elements
            const costInput = document.getElementById('cost-input');
            const marginInput = document.getElementById('margin-input');
            const sellingPriceDisplay = document.getElementById('selling-price-display');
            const profitDisplay = document.getElementById('profit-display');

            // History Modal Elements
            const viewHistoryBtn = document.getElementById('view-history-btn');
            const historyModal = document.getElementById('history-modal');
            const closeHistoryModal = document.getElementById('close-history-modal');
            const historyModalContent = document.getElementById('history-modal-content');

            // Settings Modal Elements
            const settingsBtn = document.getElementById('settings-btn');
            const settingsModal = document.getElementById('settings-modal');
            const closeSettingsModal = document.getElementById('close-settings-modal');
            const currencyFromInput = document.getElementById('currency-from-input');
            const currencyToInput = document.getElementById('currency-to-input');
            const saveSettingsBtn = document.getElementById('save-settings-btn');


            // --- State ---
            const calculator = {
                displayValue: '0',
                firstOperand: null,
                waitingForSecondOperand: false,
                operator: null,
                justCalculated: false,
            };
            
            const operatorSymbols = { '/': '÷', '*': '×', '+': '+', '-': '-' };
            let exchangeRate = 0;
            let rateDate = null; 
            // True: From (Principal) -> To (Secundaria). False: To (Secundaria) -> From (Principal)
            let isBsToUsd = true; 
            let rateHistory = []; // Array de objetos: { rate: number, date: string }
            let currencyLabels = { from: 'Bs', to: 'USD' };

            // --- Utility Functions ---

            /**
             * Formatea la fecha de la tasa al formato pedido: Viernes 26/09/2025.
             * @param {string} dateIsoString - La fecha en formato ISO string.
             * @returns {string} - La fecha formateada o cadena vacía si es nula.
             */
            function formatRateDate(dateIsoString) {
                if (!dateIsoString) return 'Tasa sin fecha';
                
                try {
                    const date = new Date(dateIsoString);
                    // Opciones para el formato de fecha completo y español (Venezuela)
                    const options = {
                        weekday: 'long', 
                        day: '2-digit',   
                        month: '2-digit', 
                        year: 'numeric'   
                    };
                    
                    const dateParts = new Intl.DateTimeFormat('es-VE', options).formatToParts(date);
                    
                    const weekday = dateParts.find(p => p.type === 'weekday').value;
                    const day = dateParts.find(p => p.type === 'day').value;
                    const month = dateParts.find(p => p.type === 'month').value;
                    const year = dateParts.find(p => p.type === 'year').value;

                    // Formato deseado: Viernes 26/09/2025
                    return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)} ${day}/${month}/${year}`;

                } catch (e) {
                    console.error("Error al formatear la fecha:", e);
                    return 'Fecha inválida';
                }
            }
            
            /**
             * Formatea un número o string de número a formato de moneda venezolano 
             * (separador de miles con punto, decimal con coma).
             * @param {string} numStr - El número sin formato (ej: "1234.56").
             * @returns {string} - El número formateado (ej: "1.234,56").
             */
            function formatDisplayNumber(numStr) {
                // El número interno de JS usa '.' como decimal. Reemplaza cualquier coma por punto para el parseo inicial.
                const normalizedStr = String(numStr).replace(',', '.'); 
                const parts = normalizedStr.split('.');
                
                let integer = parts[0];
                let decimal = parts.length > 1 ? parts[1] : '';

                // Asegurar que el entero es un número válido para el formato de miles
                const formattedInteger = new Intl.NumberFormat('es-VE').format(parseFloat(integer));
                
                // Si hay decimales, usa la coma (',') para separarlos, solo si la parte entera es numérica.
                if (decimal.length > 0 && !isNaN(parseFloat(integer))) {
                     return `${formattedInteger},${decimal}`;
                }
                
                return formattedInteger;
            }

            /**
             * Formatea el resultado de la conversión (el valor 'To') para limitar a 2 decimales.
             * @param {number} num - El número de punto flotante a formatear.
             * @returns {string} - El número formateado a 2 decimales (ej: "12,35").
             */
            function formatConversionResult(num) {
                if (isNaN(num)) return '0,00';

                // 1. Redondea y fija a 2 decimales (esto genera un string con '.')
                let fixedValue = num.toFixed(2);
                
                // 2. Convierte el separador decimal de punto a coma para el formato de visualización en español.
                let commaSeparated = fixedValue.replace('.', ',');
                
                // 3. Aplica formato de separador de miles (punto).
                const parts = commaSeparated.split(',');
                const integer = parts[0];
                const decimal = parts.length > 1 ? parts[1] : '00';
                
                // Formatear el entero con separador de miles (punto)
                const formattedInteger = new Intl.NumberFormat('es-VE').format(parseFloat(integer));
                
                // Reconstruir con el decimal fijo (coma)
                return `${formattedInteger},${decimal}`;
            }
            
            /**
             * Formatea un número simple (como una tasa o un resultado de margen) a 2 decimales con el formato US/estándar.
             * Usado para resultados en USD.
             * @param {number} num - El número a formatear.
             * @returns {string} - El número formateado (ej: "1,234.56").
             */
            function formatUSDCurrency(num) {
                if (isNaN(num)) return '0.00';
                return new Intl.NumberFormat('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                }).format(num);
            }


            /**
             * Convierte un string formateado (ej: "1.234,56") a un número decimal estándar (ej: 1234.56).
             * Esto es crucial para la lógica del Swap y los cálculos.
             * @param {string} formattedStr - El string formateado en español.
             * @returns {number} - El número de punto flotante.
             */
            function parseFormattedNumber(formattedStr) {
                 // 1. Elimina el separador de miles (punto)
                let cleanStr = formattedStr.replace(/\./g, ''); 
                // 2. Reemplaza el separador decimal (coma) por punto
                cleanStr = cleanStr.replace(',', '.');
                return parseFloat(cleanStr) || 0;
            }


            /**
             * Muestra un mensaje temporal en la tostada.
             */
            function showToast(message, isError = false) {
                toast.textContent = message;
                toast.className = `fixed bottom-5 text-white py-2 px-5 rounded-lg opacity-0 transform translate-y-10 ${isError ? 'bg-red-500' : 'bg-green-500'}`;
                
                setTimeout(() => {
                    toast.classList.remove('opacity-0', 'translate-y-10');
                    toast.classList.add('opacity-100', 'translate-y-0');
                }, 10);

                setTimeout(() => {
                    toast.classList.remove('opacity-100', 'translate-y-0');
                    toast.classList.add('opacity-0', 'translate-y-10');
                }, 2500);
            }

            /**
             * Calcula el porcentaje de cambio de Old Rate a New Rate.
             */
            function calculatePercentageChange(oldRate, newRate) {
                if (oldRate <= 0) return 0;
                return ((newRate - oldRate) / oldRate) * 100;
            }

            /**
             * Muestra el porcentaje de cambio en el área designada.
             */
            function updatePercentageDisplay(percentage) {
                percentageDisplay.classList.remove('text-green-500', 'text-red-500', 'text-gray-400');
                
                if (percentage === 0) {
                    percentageDisplay.innerHTML = '<span class="text-gray-400">0.00%</span>';
                } else {
                    const sign = percentage > 0 ? '+' : '';
                    const colorClass = percentage > 0 ? 'text-green-500' : 'text-red-500';
                    const iconSvg = percentage > 0 
                        ? `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 inline arrow-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>`
                        : `<svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 inline arrow-down" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="5 12 12 19 19 12"></polyline></svg>`;
                    
                    percentageDisplay.innerHTML = `<span class="${colorClass}">${iconSvg} ${sign}${Math.abs(percentage).toFixed(2)}%</span>`;
                    
                    localStorage.setItem('venLastRateChangePercentage', percentage);
                }
            }


            // --- Main Conversion & Display ---
            function updateDisplays() {
                // Actualiza el valor de entrada (From Currency)
                fromCurrencyDisplay.textContent = formatDisplayNumber(calculator.displayValue);

                // Actualiza el historial de la operación si existe
                const historyText = (calculator.operator && calculator.firstOperand !== null) 
                    ? `${formatDisplayNumber(String(calculator.firstOperand))} ${operatorSymbols[calculator.operator]}` 
                    : '';
                calculationHistory.textContent = historyText;

                // Muestra la fecha de la tasa actual
                rateDateDisplay.textContent = formatRateDate(rateDate);

                // Obtiene el número a convertir (debe ser el valor estándar, no formateado con comas)
                const numberToConvert = parseFormattedNumber(calculator.displayValue); 
                
                if (isNaN(numberToConvert)) {
                     toCurrencyDisplay.textContent = '0,00';
                     return;
                }
                
                let toValue = 0;
                if (exchangeRate > 0) {
                    // Lógica de Conversión:
                    // isBsToUsd=True: Conversión de la moneda 'from' (Principal) a la 'to' (Secundaria) (DIVIDIR por la tasa).
                    // isBsToUsd=False: Conversión de la moneda 'from' (Secundaria) a la 'to' (Principal) (MULTIPLICAR por la tasa).
                    toValue = isBsToUsd ? numberToConvert / exchangeRate : numberToConvert * exchangeRate;
                }
                
                // Muestra el resultado aplicando el formato de 2 decimales
                toCurrencyDisplay.textContent = formatConversionResult(toValue);
            }

            /**
             * Intercambia las monedas y mueve el resultado de la conversión al campo de entrada.
             */
            function swapCurrencies() {
                // 1. Obtiene el valor actualmente mostrado en el campo de RESULTADO ('To')
                const currentOutputText = toCurrencyDisplay.textContent;
                // 2. Parsea el valor formateado (ej: 1.234,56 -> 1234.56)
                const currentOutputValue = parseFormattedNumber(currentOutputText);
                
                // 3. Reinicia la calculadora (limpia operadores y operandos, pero no el valor de la pantalla)
                resetCalculator(false); 

                // 4. Establece el valor de la nueva entrada como el resultado anterior (limita a 2 decimales para el swap)
                if (!isNaN(currentOutputValue) && currentOutputValue >= 0) {
                    // Fija a 2 decimales y usa el punto como separador decimal para la lógica interna del calculador.
                    let cleanValue = currentOutputValue.toFixed(2); 
                    
                    // Si el resultado es cero, asegúrate de que el valor interno sea "0"
                    if (parseFloat(cleanValue) === 0) {
                         cleanValue = '0';
                    }
                    calculator.displayValue = cleanValue;
                } else {
                    calculator.displayValue = '0';
                }

                // 5. Invierte la dirección de la conversión
                isBsToUsd = !isBsToUsd;
                
                // 6. Actualiza las etiquetas
                const fromLabelText = isBsToUsd ? currencyLabels.from : currencyLabels.to;
                const toLabelText = isBsToUsd ? currencyLabels.to : currencyLabels.from;
                
                fromCurrencyLabel.textContent = fromLabelText;
                toCurrencyLabel.textContent = toLabelText;
                
                // Actualiza las clases visuales de colores
                fromCurrencyLabel.classList.toggle('text-cyan-400', isBsToUsd);
                fromCurrencyLabel.classList.toggle('text-gray-300', !isBsToUsd);
                toCurrencyLabel.classList.toggle('text-cyan-400', !isBsToUsd);
                toCurrencyLabel.classList.toggle('text-gray-300', isBsToUsd);

                // 7. Vuelve a calcular y actualizar
                updateDisplays();
            }

            /**
             * Guarda la nueva tasa, actualiza el historial completo, la fecha, y calcula el porcentaje.
             */
            function saveRate() {
                const rateValue = parseFloat(rateInput.value);
                
                if (!isNaN(rateValue) && rateValue > 0) {
                    
                    const oldRateForComparison = exchangeRate;

                    // 1. Guarda la tasa actual como "anterior" (para el botón de restaurar rápido)
                    if (exchangeRate > 0) {
                        localStorage.setItem('venPreviousRate', exchangeRate);
                    }
                    
                    // 2. Guarda la nueva tasa y su fecha
                    exchangeRate = rateValue;
                    rateDate = new Date().toISOString(); // Guarda la fecha y hora actual
                    
                    localStorage.setItem('venExchangeRate', exchangeRate); 
                    localStorage.setItem('venRateDate', rateDate);

                    // 3. Guarda en el historial completo (rateHistory)
                    const newRateEntry = {
                        rate: rateValue,
                        date: rateDate // Usa la misma fecha que se guardó
                    };
                    // Agrega la nueva entrada al inicio y limita a 10 entradas
                    rateHistory.unshift(newRateEntry);
                    if (rateHistory.length > 10) {
                        rateHistory.pop();
                    }
                    localStorage.setItem('venRateHistory', JSON.stringify(rateHistory));

                    // 4. Calcula y muestra el porcentaje de cambio
                    if (oldRateForComparison > 0) {
                        const percentage = calculatePercentageChange(oldRateForComparison, exchangeRate);
                        updatePercentageDisplay(percentage);
                    } else {
                        updatePercentageDisplay(0);
                    }

                    showToast(`Tasa de ${exchangeRate.toFixed(4)} ${currencyLabels.from}/${currencyLabels.to} guardada.`);
                    updateDisplays();
                } else {
                    showToast('Por favor, introduce una tasa válida (mayor que 0).', true);
                }
            }
            
            /**
             * Aplica una tasa específica como la actual, actualiza el display y recalcula el porcentaje.
             * Utilizado por el botón "Restaurar Última Guardada" y por el modal de historial.
             * @param {object} rateEntry - Objeto { rate: number, date: string }
             */
            function applyNewRate(rateEntry) {
                const rateToApply = rateEntry.rate;
                const dateToApply = rateEntry.date;

                const currentRate = exchangeRate;

                // 1. La tasa actual pasa a ser la 'anterior'
                localStorage.setItem('venPreviousRate', currentRate);

                // 2. Establece la nueva tasa y fecha
                exchangeRate = rateToApply;
                rateDate = dateToApply;
                rateInput.value = rateToApply.toFixed(4); // Asegura que el input muestre la tasa
                localStorage.setItem('venExchangeRate', rateToApply);
                localStorage.setItem('venRateDate', rateDate);

                // 3. Calcula y muestra el porcentaje de cambio
                const percentage = calculatePercentageChange(currentRate, rateToApply);
                updatePercentageDisplay(percentage);

                showToast(`Tasa de ${rateToApply.toFixed(4)} ${currencyLabels.from}/${currencyLabels.to} aplicada.`);
                updateDisplays();
            }

            /**
             * Restaura la tasa guardada en 'venPreviousRate'.
             */
            function restorePreviousRate() {
                const previousRateStr = localStorage.getItem('venPreviousRate');
                
                if (previousRateStr && parseFloat(previousRateStr) > 0) {
                    const oldRateToRestore = parseFloat(previousRateStr);
                    // Cuando restauramos una tasa anterior, no tenemos su fecha exacta, usamos la fecha actual.
                    applyNewRate({ rate: oldRateToRestore, date: new Date().toISOString() }); 
                } else {
                    showToast('No hay una tasa anterior guardada para restaurar.', true);
                }
            }
            
            // --- Margin Calculator Logic (Sidebar) ---
            
            /**
             * Calcula el precio de venta y la ganancia basados en el costo y el margen.
             */
            function calculateProfitMargin() {
                const cost = parseFloat(costInput.value);
                const marginPercent = parseFloat(marginInput.value);

                if (isNaN(cost) || cost < 0) {
                    sellingPriceDisplay.textContent = 'Costo Inválido';
                    profitDisplay.textContent = '0.00';
                    return;
                }
                
                if (isNaN(marginPercent) || marginPercent < 0) {
                    sellingPriceDisplay.textContent = formatUSDCurrency(cost);
                    profitDisplay.textContent = '0.00';
                    return;
                }

                // Cálculo: Precio de Venta = Costo * (1 + Margen / 100)
                const marginFactor = 1 + (marginPercent / 100);
                const sellingPrice = cost * marginFactor;
                const profit = sellingPrice - cost;

                sellingPriceDisplay.textContent = formatUSDCurrency(sellingPrice);
                profitDisplay.textContent = formatUSDCurrency(profit);
            }


            // --- Modal and Sidebar Functions ---

            function renderHistory() {
                historyModalContent.innerHTML = ''; // Limpia el contenido

                if (rateHistory.length === 0) {
                    historyModalContent.innerHTML = '<p class="text-gray-400 text-center py-4">Aún no has guardado ninguna tasa.</p>';
                    return;
                }

                const listHTML = rateHistory.map((entry) => {
                    // Formatear la tasa con los labels de moneda guardados
                    const formattedRate = `${entry.rate.toFixed(4)} ${currencyLabels.from}/${currencyLabels.to}`;
                    const formattedDate = formatRateDate(entry.date);
                    
                    const isCurrent = entry.rate === exchangeRate && entry.date === rateDate; 

                    return `
                        <div class="flex justify-between items-center bg-gray-700 p-3 rounded-lg border-l-4 ${isCurrent ? 'border-indigo-400' : 'border-gray-600'}">
                            <div>
                                <p class="text-xl font-bold ${isCurrent ? 'text-indigo-300' : 'text-white'}">${formattedRate}</p>
                                <p class="text-xs text-gray-400">${formattedDate} ${isCurrent ? '(Aplicada)' : ''}</p>
                            </div>
                            <button data-rate="${entry.rate}" data-date="${entry.date}" class="apply-history-btn bg-cyan-600 hover:bg-cyan-700 text-white font-semibold py-1 px-3 rounded-lg text-sm btn">
                                Aplicar
                            </button>
                        </div>
                    `;
                }).join('');

                historyModalContent.innerHTML = listHTML;
                
                // Agrega listeners a los botones "Aplicar"
                historyModalContent.querySelectorAll('.apply-history-btn').forEach(button => {
                    button.addEventListener('click', (e) => {
                        const rate = parseFloat(e.currentTarget.dataset.rate);
                        const date = e.currentTarget.dataset.date;
                        applyNewRate({ rate, date });
                        historyModal.classList.add('opacity-0', 'pointer-events-none');
                        historyModal.classList.remove('opacity-100', 'scale-100');
                    });
                });
            }

            function openHistoryModal() {
                renderHistory();
                historyModal.classList.remove('opacity-0', 'pointer-events-none');
                historyModal.classList.add('opacity-100', 'scale-100');
            }

            function closeHistoryModalHandler() {
                historyModal.classList.add('opacity-0', 'pointer-events-none');
                historyModal.classList.remove('opacity-100', 'scale-100');
            }

            function toggleSidebar() {
                sidebar.classList.toggle('open');
                overlay.classList.toggle('active');
            }

            function closeSidebar() {
                sidebar.classList.remove('open');
                overlay.classList.remove('active');
            }
            
            // --- Settings Modal Functions ---

            function openSettingsModal() {
                // Rellena los inputs con las etiquetas actuales
                currencyFromInput.value = currencyLabels.from;
                currencyToInput.value = currencyLabels.to;

                settingsModal.classList.remove('opacity-0', 'pointer-events-none');
                settingsModal.classList.add('opacity-100', 'scale-100');
            }

            function closeSettingsModalHandler() {
                settingsModal.classList.add('opacity-0', 'pointer-events-none');
                settingsModal.classList.remove('opacity-100', 'scale-100');
            }

            function saveCurrencySettings() {
                const newFrom = currencyFromInput.value.trim().toUpperCase() || 'BS';
                const newTo = currencyToInput.value.trim().toUpperCase() || 'USD';

                if (newFrom.length > 4 || newTo.length > 4) {
                     showToast('Las etiquetas no pueden tener más de 4 caracteres.', true);
                     return;
                }

                if (newFrom === newTo) {
                    showToast('Las monedas deben ser diferentes.', true);
                    return;
                }

                currencyLabels.from = newFrom;
                currencyLabels.to = newTo;

                localStorage.setItem('currencyLabels', JSON.stringify(currencyLabels));
                
                // Actualiza todos los labels en la UI
                rateLabelFrom.textContent = currencyLabels.from;
                rateLabelTo.textContent = currencyLabels.to;
                // Actualiza los labels de la conversión respetando la dirección actual
                fromCurrencyLabel.textContent = isBsToUsd ? currencyLabels.from : currencyLabels.to;
                toCurrencyLabel.textContent = isBsToUsd ? currencyLabels.to : currencyLabels.from;
                
                showToast(`Configuración de monedas guardada: ${newFrom} y ${newTo}.`);
                closeSettingsModalHandler();
            }

            // --- Load Initial State ---
            function loadState() {
                // Load Rate
                const savedRate = localStorage.getItem('venExchangeRate');
                const savedDate = localStorage.getItem('venRateDate');

                if (savedRate) {
                    exchangeRate = parseFloat(savedRate);
                } else {
                    exchangeRate = 36.00; // Default
                }
                
                if (savedDate) {
                    rateDate = savedDate;
                } else {
                    rateDate = new Date().toISOString();
                }

                rateInput.value = exchangeRate.toFixed(4); // Muestra 4 decimales en el input de la tasa

                // Load Percentage Display
                const savedPercentage = localStorage.getItem('venLastRateChangePercentage');
                if (savedPercentage) {
                    updatePercentageDisplay(parseFloat(savedPercentage));
                } else {
                    updatePercentageDisplay(0);
                }
                
                // Load Currency Labels
                const savedLabels = localStorage.getItem('currencyLabels');
                if (savedLabels) {
                    try {
                        currencyLabels = JSON.parse(savedLabels);
                    } catch (e) {
                        console.error("Error parsing currency labels from localStorage:", e);
                    }
                }
                
                // Initialize labels based on default state (isBsToUsd = true)
                rateLabelFrom.textContent = currencyLabels.from;
                rateLabelTo.textContent = currencyLabels.to;
                fromCurrencyLabel.textContent = currencyLabels.from;
                toCurrencyLabel.textContent = currencyLabels.to;
                
                // Load History
                const savedHistory = localStorage.getItem('venRateHistory');
                if (savedHistory) {
                    try {
                        rateHistory = JSON.parse(savedHistory);
                    } catch (e) {
                         console.error("Error parsing rate history from localStorage:", e);
                         rateHistory = [];
                    }
                }

                // Initial Margin Calculation
                calculateProfitMargin();

                updateDisplays();
            }

            // --- Calculator Keypad Logic (Simplified) ---
            
            /**
             * Resets the calculator state, optionally keeping the current display value.
             * @param {boolean} resetDisplay - If true, sets displayValue to '0'.
             */
            function resetCalculator(resetDisplay = true) {
                if (resetDisplay) {
                    calculator.displayValue = '0';
                }
                calculator.firstOperand = null;
                calculator.waitingForSecondOperand = false;
                calculator.operator = null;
                calculator.justCalculated = false;
            }

            function inputDigit(digit) {
                if (calculator.justCalculated) {
                    resetCalculator();
                }
                calculator.justCalculated = false;

                const { displayValue, waitingForSecondOperand } = calculator;
                if (waitingForSecondOperand) {
                    calculator.displayValue = digit;
                    calculator.waitingForSecondOperand = false;
                } else {
                    // Limita a 15 caracteres
                    // Nota: El punto decimal no cuenta para el límite de longitud aquí.
                    if (displayValue.length < 15) { 
                        calculator.displayValue = displayValue === '0' ? digit : displayValue + digit;
                    }
                }
            }
            
            function inputDecimal() {
                if (calculator.justCalculated) resetCalculator();
                calculator.justCalculated = false;
                
                // Nota: La lógica interna de JS (calculator.displayValue) usa el punto como decimal.
                if (calculator.waitingForSecondOperand) {
                    calculator.displayValue = '0.';
                    calculator.waitingForSecondOperand = false;
                    return;
                }
                // Si ya tiene un punto, no añade otro.
                if (!calculator.displayValue.includes('.')) {
                    calculator.displayValue += '.';
                }
            }

            function handleOperator(nextOperator) {
                calculator.justCalculated = false;
                const { firstOperand, operator } = calculator;
                // Usa el valor interno de `displayValue` para el cálculo.
                const inputValue = parseFloat(calculator.displayValue) || 0; 

                if (operator && calculator.waitingForSecondOperand) {
                    // Si ya hay un operador y estamos esperando el segundo, simplemente cambia el operador
                    calculator.operator = nextOperator;
                    return;
                }

                if (firstOperand == null && !isNaN(inputValue)) {
                    // Si es el primer operando, lo guarda.
                    calculator.firstOperand = inputValue;
                } else if (operator) {
                    // Si ya hay un operador y un primer operando, realiza el cálculo intermedio.
                    const result = performCalculation[operator](firstOperand, inputValue);
                    
                    if (result === "Error") {
                         showToast("Error: División por cero.", true);
                         resetCalculator();
                         return;
                    }
                    // Mantiene la precisión interna antes de mostrar y almacenar como primer operando.
                    calculator.displayValue = String(parseFloat(result.toFixed(10)));
                    calculator.firstOperand = parseFloat(result.toFixed(10));
                }

                // Prepara para el siguiente número y guarda el nuevo operador
                calculator.waitingForSecondOperand = true;
                calculator.operator = nextOperator;
            }

            function handleEquals() {
                 const { firstOperand, operator } = calculator;
                 
                 if (operator && !calculator.waitingForSecondOperand) {
                    const inputValue = parseFloat(calculator.displayValue) || 0;
                    const result = performCalculation[operator](firstOperand, inputValue);
                    
                    if (result === "Error") {
                         showToast("Error: División por cero.", true);
                         resetCalculator();
                         return;
                    }

                    // Establece el resultado final como el nuevo valor de la pantalla
                    calculator.displayValue = String(parseFloat(result.toFixed(10)));
                    calculator.firstOperand = null;
                    calculator.operator = null;
                    calculator.waitingForSecondOperand = false;
                    calculator.justCalculated = true; // Marca que el valor actual es un resultado final
                 }
            }
            
            const performCalculation = {
                '/': (first, second) => second === 0 ? "Error" : first / second,
                '*': (first, second) => first * second,
                '+': (first, second) => first + second,
                '-': (first, second) => first - second,
            };
            
            function handleBackspace() {
                if (calculator.justCalculated || calculator.waitingForSecondOperand) {
                    resetCalculator();
                    return;
                }
                let { displayValue } = calculator;
                
                // Si el valor actual es "0.", debe regresar a "0"
                if (displayValue === '0.') {
                    calculator.displayValue = '0';
                    return;
                }

                if (displayValue.length > 1 && displayValue !== '0') {
                    calculator.displayValue = displayValue.slice(0, -1);
                } else {
                    calculator.displayValue = '0';
                }
                // Si al eliminar el último carácter se queda solo el punto, lo elimina
                if (calculator.displayValue === '') { 
                    calculator.displayValue = '0';
                }
            }
            
            function handleKeyPress(key) {
                if (key >= '0' && key <= '9') inputDigit(key);
                else if (key === '.') inputDecimal();
                else if (key === '+' || key === '-' || key === '*' || key === '/') handleOperator(key);
                else if (key === '=') handleEquals();
                else if (key === 'clear') resetCalculator();
                else if (key === 'backspace') handleBackspace();
                
                updateDisplays();
            }
            
            // --- Event Listeners ---
            keypadBtns.forEach(button => {
                button.addEventListener('click', () => {
                    handleKeyPress(button.dataset.key);
                });
            });

            saveRateBtn.addEventListener('click', saveRate);
            swapBtn.addEventListener('click', swapCurrencies);
            restoreRateBtn.addEventListener('click', restorePreviousRate);
            
            // Sidebar Listeners
            menuBtn.addEventListener('click', toggleSidebar);
            closeSidebarBtn.addEventListener('click', closeSidebar);
            overlay.addEventListener('click', closeSidebar);
            
            // Margin Calculator Listeners
            costInput.addEventListener('input', calculateProfitMargin);
            marginInput.addEventListener('input', calculateProfitMargin);

            // History Modal Listeners
            viewHistoryBtn.addEventListener('click', openHistoryModal);
            closeHistoryModal.addEventListener('click', closeHistoryModalHandler);
            historyModal.addEventListener('click', (e) => { // Cierra al hacer clic fuera del contenido
                if (e.target.id === 'history-modal') {
                    closeHistoryModalHandler();
                }
            });

            // Settings Modal Listeners
            settingsBtn.addEventListener('click', openSettingsModal);
            closeSettingsModal.addEventListener('click', closeSettingsModalHandler);
            saveSettingsBtn.addEventListener('click', saveCurrencySettings);
            settingsModal.addEventListener('click', (e) => { // Cierra al hacer clic fuera del contenido
                if (e.target.id === 'settings-modal') {
                    closeSettingsModalHandler();
                }
            });

            // Carga inicial
            loadState();
        });
    