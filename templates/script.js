const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        tabButtons.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        const targetId = 'tab-' + btn.getAttribute('data-tab');
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
            targetEl.classList.add('active');
        }
    });
});

const amountFrom = document.getElementById('amount-from');
const amountTo = document.getElementById('amount-to');
const currencyFrom = document.getElementById('currency-from');
const currencyTo = document.getElementById('currency-to');
const swapBtn = document.getElementById('swap-btn');
const convertBtn = document.getElementById('convert-btn');
const historyList = document.getElementById('history-list');

const ratesInUsd = {
  USD: 1,
  BTC: 0,
  ETH: 0,
  SOL: 0,
  EUR: 0,
  UAH: 0,
  PLN: 0,
};

async function loadRates() {
    const yesterday = new Date(Date.now() - 86400000);
    const yyyy = yesterday.getFullYear();
    const mm = String(yesterday.getMonth() + 1).padStart(2, '0');
    const dd = String(yesterday.getDate()).padStart(2, '0');
    const yesterdayStr = `${yyyy}${mm}${dd}`;
    const [cryptoResponse, fiatResponse, nbuTodayRes, nbuYesterdayRes] = await Promise.all([
        fetch('https://api.bybit.com/v5/market/tickers?category=spot'),
        fetch('https://open.er-api.com/v6/latest/USD'),
        fetch('https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json'),
        fetch(`https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?date=${yesterdayStr}&json`)
    ]);

    const cryptoRates = await cryptoResponse.json();
    const fiatRates = await fiatResponse.json();
    const nbuToday = await nbuTodayRes.json();
    const nbuYesterday = await nbuYesterdayRes.json();
    
    const getCryptoInfo = (symbol) => {
        const pair = cryptoRates.result.list.find(item => item.symbol === symbol);
        return {
            price: parseFloat(pair.lastPrice),
            change: parseFloat(pair.price24hPcnt) * 100
        };
    };
    const getFiatInfo = (currency) => {
        const rate = fiatRates.rates[currency];
        return {
            price: 1 / rate,
            change: 0 // Placeholder, as fiat API doesn't provide change percentage
        };
    }

    const btc = getCryptoInfo('BTCUSDT');
    const eth = getCryptoInfo('ETHUSDT');
    const sol = getCryptoInfo('SOLUSDT');

    ratesInUsd.BTC = btc.price;
    ratesInUsd.ETH = eth.price;
    ratesInUsd.SOL = sol.price;
    ratesInUsd.UAH = 1 / fiatRates.rates.UAH;
    ratesInUsd.EUR = 1 / fiatRates.rates.EUR;
    ratesInUsd.PLN = 1 / fiatRates.rates.PLN;

    calculateExchange()

    loadCryptoMarket([
            {name: 'Bitcoin (BTC)', ...btc},
            {name: 'Ethereum (ETH)', ...eth},
            {name: 'Solana (SOL)', ...sol}
    ])

    loadFiatMarket(fiatRates.rates);
    loadActualCourses(nbuToday, nbuYesterday, btc);
};

function calculateExchange() {
    const val = parseFloat(amountFrom.value) || 0;
    const from = currencyFrom.value;
    const to = currencyTo.value;

    const inUSD = val * ratesInUsd[from];
    const result = inUSD / ratesInUsd[to];

    amountTo.value = result.toFixed(2);
}

amountFrom.addEventListener('input', calculateExchange);
currencyFrom.addEventListener('change', calculateExchange);
currencyTo.addEventListener('change', calculateExchange);

const swap = () => {
    const tempCurrency = currencyFrom.value;
    const tempAmount = amountFrom.value;
    currencyFrom.value = currencyTo.value;
    amountFrom.value = amountTo.value;
    currencyTo.value = tempCurrency;
    amountTo.value = tempAmount
    calculateExchange();
}
swapBtn.addEventListener('click', swap);

if (convertBtn && historyList) {
    convertBtn.addEventListener('click', () => {
        calculateExchange();

        const valFrom = parseFloat(amountFrom.value) || 0;
        const currFrom = currencyFrom.value;
        const valTo = amountTo.value;
        const currTo = currencyTo.value;

        if (valFrom <= 0) return;

        const li = document.createElement('li');
        li.innerHTML = `<span>${valFrom} ${currFrom} ➔ ${valTo} ${currTo}</span> <strong class="up">Щойно</strong>`;
        historyList.prepend(li);
    });
}

function loadCryptoMarket(coins) {
    const tbody = document.getElementById('crypto-market-body');
    if (!tbody) return;
    tbody.innerHTML = coins.map(coin => {
        const isUp = coin.change >= 0;
        const sign = isUp ? '+' : '';
        const formattedPrice = coin.price.toLocaleString('en-US', {
            minimumFractionDigits: coin.price < 10 ? 2 : 0,
            maximumFractionDigits: 2
        });

        return`
        <tr>
            <td><strong>${coin.name}</strong></td>
            <td>$${formattedPrice}</td>
            <td class="${isUp ? 'up' : 'down'}">${sign}${coin.change.toFixed(2)}%</td>
        </tr>
    `}).join('');
}

function loadActualCourses(nbuToday, nbuYesterday, btc) {
    const ratesList = document.getElementById('actual-rates-list');
    if (!ratesList) return;

    const getFiatStats = (code, label) => {
        const todayItem = nbuToday.find(item => item.cc === code);
        const yestItem = nbuYesterday.find(item => item.cc === code);

        const rate = todayItem ? todayItem.rate : 0;
        const diff = (todayItem && yestItem) ? (todayItem.rate - yestItem.rate) : 0;

        return { name: label, rate, diff, isPercent: false };
    };

    const courses = [
        getFiatStats('USD', 'US USD'),
        getFiatStats('EUR', 'EU EUR'),
        getFiatStats('GBP', 'GB GBP'),
        getFiatStats('PLN', 'PL PLN'),
        { name: '₿ BTC', rate: btc.price, diff: btc.change, isPercent: true }
    ];

    ratesList.innerHTML = courses.map(course => {
        const isUp = course.diff >= 0;
        const arrow = isUp ? '▲' : '▼';
        const sign = isUp ? '+' : '';
        const suffix = course.isPercent ? '%' : '';
        const formattedRate = course.rate.toLocaleString('ru-RU', {
            minimumFractionDigits: course.isPercent ? 0 : 2,
            maximumFractionDigits: course.isPercent ? 0 : 2
        });

        return `
        <li>
            <span>${course.name}</span>
            <strong>${formattedRate}</strong>
            <span class="${isUp ? 'up' : 'down'}">${arrow} ${sign}${course.diff.toFixed(2)}${suffix}</span>
        </li>
        `;}).join('');
}

function loadFiatMarket(rates) {
    const tbody = document.getElementById('fiat-market-body');
    if (!tbody) return;

    const usdToUah = rates.UAH;
    const eurToUah = rates.UAH / rates.EUR;
    const plnToUah = rates.UAH / rates.PLN;

    const pairs = [
        { pair: 'USD / UAH', rate: usdToUah},
        { pair: 'EUR / UAH', rate: eurToUah},
        { pair: 'PLN / UAH', rate: plnToUah}
    ];

    tbody.innerHTML = pairs.map(item => `
        <tr>
            <td><strong>${item.pair}</strong></td>
            <td>${(item.rate * 0.995).toFixed(2)}</td>
            <td>${(item.rate * 1.005).toFixed(2)}</td>
        </tr>
    `).join('');
}

const navLinks = document.querySelectorAll('.nav-link');
const pageSections = document.querySelectorAll('.page-section');

navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();

        navLinks.forEach(l => l.classList.remove('active'));
        pageSections.forEach(p => p.classList.remove('active'));

        link.classList.add('active');
        const pageId = link.getAttribute('data-page');
        const targetPage = document.getElementById(pageId);
        if (targetPage) {
            targetPage.classList.add('active');
        }
    });
});

const themeBtn = document.getElementById('theme-toggle');

function applyTheme(isLight) {
    document.body.classList.toggle('light-theme', isLight);
    if (themeBtn) {
        themeBtn.textContent = isLight ? '🌙' : '☀️';
    }
}

const savedTheme = localStorage.getItem('forexHubTheme') === 'light';
applyTheme(savedTheme);

if (themeBtn) {
    themeBtn.addEventListener('click', () => {
        const isLightNow = !document.body.classList.contains('light-theme');
        applyTheme(isLightNow);
        localStorage.setItem('forexHubTheme', isLightNow ? 'light' : 'dark');
    });
}

loadRates();