'use strict';

const API_URL = 'http://127.0.0.1:8000/api';
const HOURS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];

const KEYS = {
  token: 'elite_token',
  currentUser: 'elite_current_user',
  lastBooking: 'elite_last_booking',
};

function getToken() {
  return localStorage.getItem(KEYS.token);
}

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.currentUser) || 'null');
  } catch {
    return null;
  }
}

function saveSession(token, user) {
  localStorage.setItem(KEYS.token, token);
  localStorage.setItem(KEYS.currentUser, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(KEYS.token);
  localStorage.removeItem(KEYS.currentUser);
}

async function apiFetch(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && path !== '/auth/login') {
    clearSession();
    location.replace('login.html?next=agendamento.html');
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail[0]?.msg || 'Dados inválidos.'
      : data.detail;
    throw new Error(detail || 'Erro ao comunicar com o servidor.');
  }

  return data;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function formatPrice(price) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(price);
}

function getServiceImageUrl(imagePath) {
  if (imagePath.startsWith('photo-')) {
    return `https://images.unsplash.com/${imagePath}?auto=format&fit=crop&w=750&q=80`;
  }
  return imagePath;
}

function initMenu() {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav-links');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
      nav.classList.toggle('is-open', open);
    });
  }

  // Atualiza o botão "Entrar" na Home se o usuário estiver autenticado
  const loginLink = document.querySelector('.nav-login');
  const user = getCurrentUser();
  if (loginLink && user && getToken()) {
    const firstName = user.name.split(' ')[0];
    loginLink.textContent = `Olá, ${firstName} (Sair)`;
    loginLink.href = '#';
    loginLink.addEventListener('click', event => {
      event.preventDefault();
      clearSession();
      location.reload();
    });
  }
}

async function renderServices() {
  const grid = document.querySelector('#service-grid');
  if (!grid) return;

  try {
    const services = await apiFetch('/services');
    grid.innerHTML = services.map(service => `
      <article class="service-card">
        <img 
          src="${escapeHTML(getServiceImageUrl(service.image))}" 
          alt="Inspiração de corte ${escapeHTML(service.name)}" 
          loading="lazy"
        >
        <div class="service-card-copy">
          <h3>${escapeHTML(service.name)}</h3>
          <span class="price">${formatPrice(service.price)}</span>
        </div>
      </article>`).join('');
  } catch (err) {
    grid.innerHTML = `<p class="slot-hint">Não foi possível carregar os serviços no momento.</p>`;
    console.error(err);
  }
}

function initRegister() {
  const form = document.querySelector('#register-form');
  if (!form) return;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim().toLowerCase();
    const phone = String(data.get('phone') || '').trim();
    const password = String(data.get('password') || '');
    const confirm = String(data.get('confirm') || '');
    const error = document.querySelector('#register-error');
    const submitBtn = form.querySelector('button[type="submit"]');

    error.textContent = '';

    if (name.length < 3) {
      error.textContent = 'Informe seu nome completo.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      error.textContent = 'Informe um e-mail válido.';
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      error.textContent = 'Informe um telefone válido com DDD.';
      return;
    }
    if (password.length < 8) {
      error.textContent = 'A senha deve ter pelo menos 8 caracteres.';
      return;
    }
    if (password !== confirm) {
      error.textContent = 'As senhas não coincidem.';
      return;
    }

    try {
      submitBtn.disabled = true;
      const result = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password }),
      });

      saveSession(result.token, result.user);
      const next = new URLSearchParams(location.search).get('next');
      location.href = next === 'agendamento.html' ? 'agendamento.html' : 'index.html';
    } catch (err) {
      error.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function initLogin() {
  const form = document.querySelector('#login-form');
  if (!form) return;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim().toLowerCase();
    const password = String(data.get('password') || '');
    const error = document.querySelector('#login-error');
    const submitBtn = form.querySelector('button[type="submit"]');

    error.textContent = '';

    if (!email || !password) {
      error.textContent = 'Preencha seu e-mail e sua senha.';
      return;
    }

    try {
      submitBtn.disabled = true;
      const result = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      saveSession(result.token, result.user);
      const next = new URLSearchParams(location.search).get('next');
      location.href = next === 'agendamento.html' ? 'agendamento.html' : 'index.html';
    } catch (err) {
      error.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
    }
  });
}

async function initBooking() {
  const form = document.querySelector('#booking-form');
  if (!form) return;

  if (!getToken()) {
    location.replace('login.html?next=agendamento.html');
    return;
  }

  const serviceSelect = document.querySelector('#service');
  const barberSelect = document.querySelector('#barber');
  const dateInput = document.querySelector('#date');
  const slots = document.querySelector('#slots');
  const timeInput = document.querySelector('#time');
  const error = document.querySelector('#booking-error');
  const submitBtn = form.querySelector('button[type="submit"]');
  const today = new Date();

  dateInput.min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  let servicesList = [];

  try {
    const [services, barbers] = await Promise.all([
      apiFetch('/services'),
      apiFetch('/barbers'),
    ]);

    servicesList = services;
    serviceSelect.innerHTML = '<option value="">Selecione um corte</option>';
    services.forEach(service => {
      serviceSelect.add(new Option(`${service.name} — ${formatPrice(service.price)}`, service.id));
    });

    barberSelect.innerHTML = '<option value="">Selecione um profissional</option>';
    barbers.forEach(barber => {
      barberSelect.add(new Option(barber.name, barber.id));
    });
  } catch (err) {
    error.textContent = 'Erro ao carregar serviços e barbeiros do servidor.';
  }

  const updatePrice = () => {
    const selectedId = Number(serviceSelect.value);
    const service = servicesList.find(item => item.id === selectedId);
    document.querySelector('#booking-price').textContent = service
      ? `Valor do serviço: ${formatPrice(service.price)}`
      : 'Selecione um serviço para ver o valor';
  };

  const renderSlots = async () => {
    timeInput.value = '';
    const date = dateInput.value;
    const barberId = barberSelect.value;

    if (!date || !barberId) {
      slots.innerHTML = '<p class="slot-hint">Selecione um barbeiro e uma data.</p>';
      return;
    }

    if (new Date(`${date}T12:00:00`).getDay() === 0) {
      slots.innerHTML = '<p class="slot-hint">Não abrimos aos domingos. Escolha outra data.</p>';
      return;
    }

    slots.innerHTML = '<p class="slot-hint">Buscando horários disponíveis...</p>';

    try {
      const occupiedTimes = await apiFetch(`/bookings/occupied?barber_id=${encodeURIComponent(barberId)}&date=${encodeURIComponent(date)}`);
      slots.innerHTML = HOURS.map(hour => {
        const reserved = occupiedTimes.includes(hour);
        return `<button class="slot-button" type="button" data-time="${hour}" aria-pressed="false" ${reserved ? 'disabled aria-label="' + hour + ', já reservado"' : ''}>${hour}</button>`;
      }).join('');
    } catch (err) {
      slots.innerHTML = '<p class="slot-hint">Erro ao carregar horários.</p>';
    }
  };

  serviceSelect.addEventListener('change', updatePrice);
  barberSelect.addEventListener('change', renderSlots);
  dateInput.addEventListener('change', renderSlots);

  slots.addEventListener('click', event => {
    const button = event.target.closest('.slot-button');
    if (!button || button.disabled) return;
    slots.querySelectorAll('.slot-button').forEach(item => item.setAttribute('aria-pressed', 'false'));
    button.setAttribute('aria-pressed', 'true');
    timeInput.value = button.dataset.time;
    error.textContent = '';
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    error.textContent = '';

    const serviceId = Number(serviceSelect.value);
    const barberId = Number(barberSelect.value);
    const date = dateInput.value;
    const time = timeInput.value;

    if (!serviceId || !barberId || !date || !time) {
      error.textContent = 'Escolha o serviço, o barbeiro, a data e um horário disponível.';
      return;
    }

    try {
      submitBtn.disabled = true;
      const created = await apiFetch('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          service_id: serviceId,
          barber_id: barberId,
          date,
          time,
        }),
      });

      localStorage.setItem(KEYS.lastBooking, String(created.id));
      location.href = 'sucesso.html';
    } catch (err) {
      error.textContent = err.message;
      await renderSlots();
    } finally {
      submitBtn.disabled = false;
    }
  });
}

async function initSuccess() {
  const container = document.querySelector('#confirmation-details');
  if (!container) return;

  const id = localStorage.getItem(KEYS.lastBooking);
  if (!id || !getToken()) {
    container.innerHTML = '<p>Não encontramos um agendamento recente. <a class="text-link" href="agendamento.html">Fazer agendamento ↗</a></p>';
    return;
  }

  container.innerHTML = '<p>Carregando detalhes da reserva...</p>';

  try {
    const booking = await apiFetch(`/bookings/${encodeURIComponent(id)}`);
    const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${booking.date}T12:00:00Z`));
    const details = [
      ['CLIENTE', booking.name],
      ['SERVIÇO', booking.service],
      ['BARBEIRO', booking.barber],
      ['DATA', date],
      ['HORÁRIO', booking.time],
      ['VALOR', formatPrice(booking.price)],
    ];

    container.innerHTML = details.map(([label, value]) => `<div><span>${label}</span>${escapeHTML(value)}</div>`).join('');
  } catch (err) {
    container.innerHTML = '<p>Não foi possível carregar os detalhes deste agendamento. <a class="text-link" href="agendamento.html">Fazer novo agendamento ↗</a></p>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initMenu();
  renderServices();
  initRegister();
  initLogin();
  initBooking();
  initSuccess();
});