/**
 * AeroGestión · Módulos SPA del Panel de Administración (9 Tablas Operativas)
 * Sin recarga de página y SIN borrado físico (solo creación, lectura/búsqueda, edición y estado).
 *   1. Usuarios (usuarios + personas)
 *   2. Personas (personas)
 *   3. Roles (roles)
 *   4. Bases Operativas (bases)
 *   5. Flota de Aeronaves (aviones)
 *   6. Pilotos y Tripulantes (pilotos + tripulantes)
 *   7. Vuelos y Asignación de Tripulación (vuelos + asignacion_tripulacion)
 */
(function () {
  document.addEventListener('DOMContentLoaded', () => {
    let activeTab = 'usuarios';

    // Caches locales SPA
    let personasCache = [];
    let rolesCache = [];
    let basesCache = [];
    let avionesCache = [];
    let pilotosCache = [];
    let personasSinPiloto = [];
    let tripulantesCache = [];
    let personasSinTripulante = [];
    let vuelosCache = [];
    let asignacionesCache = [];

    const headerSearchInput = document.getElementById('header-search-users');

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str == null ? '' : String(str);
      return div.innerHTML;
    }

    function setText(id, val) {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.textContent = val;
    }

    function updateTelemetryCards(stats = {}) {
      setText('stat-total-usuarios', stats.usuarios);
      setText('tab-count-usuarios', stats.usuarios);
      setText('tab-count-personas', stats.personas);
      setText('tab-count-roles', stats.roles);
      setText('tab-count-bases', stats.bases);
      setText('tab-count-aviones', stats.aviones);
      setText('stat-pilotos-activos', stats.pilotos_activos);
      if (stats.aviones_operativos !== undefined && stats.aviones !== undefined) {
        setText('stat-aeronaves-servicio', `${stats.aviones_operativos}/${stats.aviones}`);
      }
      if (stats.pilotos_total !== undefined && stats.tripulantes_total !== undefined) {
        setText('tab-count-personal', stats.pilotos_total + stats.tripulantes_total);
      }
      setText('tab-count-vuelos', stats.vuelos);
      setText('stat-vuelos-total', stats.vuelos);
      setText('stat-vuelos-programados', stats.vuelos_programados);
    }

    /* ========================================================================
       NAVEGACIÓN SPA POR PESTAÑAS
       ======================================================================== */
    const tabButtons = document.querySelectorAll('[data-spa-tab]');
    const sections = {
      usuarios: document.getElementById('spa-section-usuarios'),
      personas: document.getElementById('spa-section-personas'),
      roles: document.getElementById('spa-section-roles'),
      bases: document.getElementById('spa-section-bases'),
      aviones: document.getElementById('spa-section-aviones'),
      personal: document.getElementById('spa-section-personal'),
      vuelos: document.getElementById('spa-section-vuelos'),
    };

    const searchInputIds = {
      usuarios: 'search-users',
      personas: 'search-personas',
      roles: 'search-roles',
      bases: 'search-bases',
      aviones: 'search-aviones',
      personal: 'search-pilotos',
      vuelos: 'search-vuelos',
    };

    function switchTab(targetTab) {
      if (!sections[targetTab]) return;
      activeTab = targetTab;

      tabButtons.forEach((btn) => {
        const isCurrent = btn.getAttribute('data-spa-tab') === targetTab;
        btn.classList.toggle('active', isCurrent);
        btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
      });

      Object.keys(sections).forEach((key) => {
        if (sections[key]) sections[key].classList.toggle('d-none', key !== targetTab);
      });

      if (headerSearchInput) {
        const localInput = document.getElementById(searchInputIds[targetTab]);
        headerSearchInput.value = localInput ? localInput.value : '';
      }

      if (targetTab === 'personas') {
        loadPersonas();
        loadBases({ silent: true });
      } else if (targetTab === 'roles') {
        loadRoles();
      } else if (targetTab === 'bases') {
        loadBases();
      } else if (targetTab === 'aviones') {
        loadAviones();
        loadBases({ silent: true });
      } else if (targetTab === 'personal') {
        loadPilotos();
        loadTripulantes();
      } else if (targetTab === 'vuelos') {
        loadBases({ silent: true });
        loadAviones({ silent: true });
        loadPilotos({ silent: true });
        loadTripulantes({ silent: true });
        loadVuelos();
        loadAsignaciones();
      }
    }

    tabButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        switchTab(btn.getAttribute('data-spa-tab'));
      });
    });

    if (headerSearchInput) {
      headerSearchInput.addEventListener('input', () => {
        const val = headerSearchInput.value;
        const local = document.getElementById(searchInputIds[activeTab]);
        if (local) {
          local.value = val;
          local.dispatchEvent(new Event('input'));
        }
      });
    }

    /* ========================================================================
       MÓDULO 1: GESTIÓN DE USUARIOS (usuarios + personas)
       ======================================================================== */
    const userModal = document.getElementById('userModal')
      ? new bootstrap.Modal(document.getElementById('userModal'))
      : null;
    const userForm = document.getElementById('user-crud-form');

    const uId = document.getElementById('modal_user_id');
    const uCedula = document.getElementById('modal_cedula');
    const uTelefono = document.getElementById('modal_telefono');
    const uNombres = document.getElementById('modal_nombres');
    const uApellidos = document.getElementById('modal_apellidos');
    const uDireccion = document.getElementById('modal_direccion');
    const uBase = document.getElementById('modal_id_base');
    const uEmail = document.getElementById('modal_email');
    const uRol = document.getElementById('modal_id_rol');
    const uEstado = document.getElementById('modal_estado');
    const uPassword = document.getElementById('modal_password');

    const usersTbody = document.getElementById('users-tbody');
    const searchUsers = document.getElementById('search-users');
    const filterRole = document.getElementById('filter-role');
    const filterStatus = document.getElementById('filter-status');
    const visibleUsersCount = document.getElementById('visible-count');
    const emptyUsersState = document.getElementById('empty-users-state');

    function enforceDigits(el) {
      if (!el) return;
      el.addEventListener('input', () => {
        const c = el.value.replace(/\D/g, '');
        if (c !== el.value) el.value = c;
      });
    }

    function enforceLetters(el) {
      if (!el) return;
      el.addEventListener('input', () => {
        const c = el.value.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]/g, '');
        if (c !== el.value) el.value = c;
      });
    }

    [uCedula, uTelefono].forEach(enforceDigits);
    [uNombres, uApellidos].forEach(enforceLetters);

    function applyUserFilters() {
      if (!usersTbody) return;
      const query = (searchUsers ? searchUsers.value : '').trim().toLowerCase();
      const role = filterRole ? filterRole.value : '';
      const status = filterStatus ? filterStatus.value : '';
      const rows = Array.from(usersTbody.querySelectorAll('tr[data-user-id]'));
      let shown = 0;

      rows.forEach((row) => {
        const text = row.textContent.toLowerCase();
        const rowRole = row.getAttribute('data-role') || '';
        const rowStatus = row.getAttribute('data-status') || '';
        const visible =
          (!query || text.includes(query)) &&
          (!role || rowRole === role) &&
          (!status || rowStatus === status);
        row.classList.toggle('d-none', !visible);
        if (visible) shown++;
      });

      if (visibleUsersCount) visibleUsersCount.textContent = `${shown} registros`;
      if (emptyUsersState) emptyUsersState.classList.toggle('d-none', shown > 0);
    }

    if (searchUsers) {
      searchUsers.addEventListener('input', () => {
        if (headerSearchInput && activeTab === 'usuarios') headerSearchInput.value = searchUsers.value;
        applyUserFilters();
      });
    }
    if (filterRole) filterRole.addEventListener('change', applyUserFilters);
    if (filterStatus) filterStatus.addEventListener('change', applyUserFilters);

    function openCreateUserModal() {
      if (!userForm || !userModal) return;
      userForm.reset();
      uId.value = '';
      userForm.action = '/admin/usuarios';
      setText('modal-eyebrow', 'Registro de Personal');
      setText('modal-title-text', 'Registrar Nuevo Usuario');
      setText('btn-save-text', 'Crear Usuario');
      uPassword.required = true;
      setText('modal_password_label', 'Contraseña');
      setText('modal_password_hint', 'Debe incluir al menos 8 caracteres, combinando letras y números.');
      uEstado.value = 'ACTIVO';
      userModal.show();
    }

    function openEditUserModal(u) {
      if (!userForm || !userModal) return;
      userForm.reset();
      uId.value = u.id_usuario;
      userForm.action = `/admin/usuarios/update/${u.id_usuario}`;
      setText('modal-eyebrow', `Actualización de Usuario #${u.id_usuario}`);
      setText('modal-title-text', `Editar Usuario: ${u.nombres} ${u.apellidos}`);
      setText('btn-save-text', 'Guardar Cambios');

      uCedula.value = u.cedula_identidad || '';
      uTelefono.value = u.telefono || '';
      uNombres.value = u.nombres || '';
      uApellidos.value = u.apellidos || '';
      uDireccion.value = u.direccion || '';
      uBase.value = u.id_base || '';
      uEmail.value = u.email || '';
      uRol.value = u.id_rol || '';
      uEstado.value = ['ACTIVO', 'INACTIVO', 'BLOQUEADO'].includes(u.estado) ? u.estado : 'ACTIVO';

      uPassword.value = '';
      uPassword.required = false;
      setText('modal_password_label', 'Nueva Contraseña (Opcional)');
      setText('modal_password_hint', 'Deja este campo vacío si deseas conservar la contraseña actual.');
      userModal.show();
    }

    document.getElementById('btn-open-create')?.addEventListener('click', openCreateUserModal);

    function buildUserRowHtml(u) {
      const roleCls = u.rol === 'ADMINISTRADOR' ? 'role-admin' : u.rol === 'PILOTO' ? 'role-piloto' : '';
      const statusCls = u.estado === 'ACTIVO' ? 'status-ok' : u.estado === 'INACTIVO' ? 'status-warn' : 'status-bad';
      const isActivo = u.estado === 'ACTIVO';
      const initial = (u.nombres || 'U').charAt(0).toUpperCase();
      const baseText = u.nombre_ciudad ? `${u.codigo_iata} · ${u.nombre_ciudad}` : u.codigo_iata;

      return `
        <td>
          <div class="fw-semibold">${escapeHtml(u.cedula_identidad || '—')}</div>
          <small class="text-muted-aero">ID #${escapeHtml(u.id_usuario)}</small>
        </td>
        <td>
          <div class="d-flex align-items-center gap-3">
            <div class="avatar avatar-subtle">${escapeHtml(initial)}</div>
            <div>
              <div class="fw-semibold">${escapeHtml(u.nombres)} ${escapeHtml(u.apellidos)}</div>
              <small class="text-muted-aero">${escapeHtml(u.email)}</small>
            </div>
          </div>
        </td>
        <td>
          <div>${escapeHtml(u.telefono || '—')}</div>
          <small class="text-muted-aero text-truncate d-inline-block" style="max-width: 180px;" title="${escapeHtml(u.direccion || '')}">${escapeHtml(u.direccion || '')}</small>
        </td>
        <td><span class="role-badge ${roleCls}">${escapeHtml(u.rol)}</span></td>
        <td><span class="base-badge"><i class="bi bi-geo-alt"></i>${escapeHtml(baseText)}</span></td>
        <td><span class="status ${statusCls} user-status-badge">${escapeHtml(u.estado)}</span></td>
        <td class="text-end">
          <div class="d-inline-flex align-items-center gap-2">
            <button type="button" class="btn-table-action btn-edit-user" title="Editar datos del usuario">
              <i class="bi bi-pencil"></i><span>Editar</span>
            </button>
            <button type="button" class="btn-table-action ${isActivo ? 'btn-warn-soft' : 'btn-activate'} btn-toggle-status" title="Cambiar estado de la cuenta">
              <i class="bi ${isActivo ? 'bi-slash-circle' : 'bi-person-check'}"></i>
              <span class="toggle-label">${isActivo ? 'Estado' : 'Activar'}</span>
            </button>
          </div>
        </td>
      `;
    }

    function upsertUserRow(u) {
      if (!u || !usersTbody) return;
      let tr = usersTbody.querySelector(`tr[data-user-id="${u.id_usuario}"]`);
      if (!tr) {
        tr = document.createElement('tr');
        tr.setAttribute('data-user-id', u.id_usuario);
        usersTbody.prepend(tr);
      }
      tr.setAttribute('data-role', u.rol);
      tr.setAttribute('data-status', u.estado);
      tr.setAttribute('data-user', JSON.stringify(u));
      tr.innerHTML = buildUserRowHtml(u);
      applyUserFilters();
    }

    usersTbody?.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.btn-edit-user');
      if (editBtn) {
        const row = editBtn.closest('tr[data-user-id]');
        if (row) openEditUserModal(JSON.parse(row.getAttribute('data-user')));
        return;
      }

      const toggleBtn = e.target.closest('.btn-toggle-status');
      if (toggleBtn) {
        const row = toggleBtn.closest('tr[data-user-id]');
        if (!row) return;
        const userData = JSON.parse(row.getAttribute('data-user'));

        window.AeroSwal.fire({
          icon: 'question',
          title: `Cambiar estado de ${userData.nombres}`,
          text: `Estado actual: ${userData.estado}. Selecciona el nuevo estado de la cuenta:`,
          input: 'select',
          inputOptions: {
            ACTIVO: 'ACTIVO — Acceso habilitado',
            INACTIVO: 'INACTIVO — Cuenta desactivada',
            BLOQUEADO: 'BLOQUEADO — Acceso restringido',
          },
          inputValue: userData.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO',
          showCancelButton: true,
          confirmButtonText: 'Actualizar estado',
          cancelButtonText: 'Cancelar',
        }).then(async (result) => {
          if (!result.isConfirmed || !result.value) return;
          try {
            const res = await fetch(`/admin/usuarios/toggle-status/${userData.id_usuario}`, {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({ estado: result.value }),
            });
            const payload = await res.json();
            if (!res.ok || !payload.ok) {
              return window.notify({
                icon: 'error',
                title: payload.title || 'No se pudo completar la acción',
                list: payload.errors || [payload.message || 'Ocurrió un error al cambiar el estado.'],
              });
            }
            if (payload.usuario) upsertUserRow(payload.usuario);
            if (payload.stats) updateTelemetryCards(payload.stats);
            window.notify({ icon: 'success', title: 'Estado actualizado', text: payload.message, toast: true });
          } catch (err) {
            window.notify({ icon: 'error', title: 'Error de conexión', text: 'No fue posible comunicarse con el servidor.' });
          }
        });
      }
    });

    userForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const isCreating = !uId.value;
      const payloadData = {
        cedula: uCedula.value.trim(),
        telefono: uTelefono.value.trim(),
        nombres: uNombres.value.trim(),
        apellidos: uApellidos.value.trim(),
        direccion: uDireccion.value.trim(),
        id_base: uBase.value,
        email: uEmail.value.trim(),
        id_rol: uRol.value,
        estado: uEstado.value,
        password: uPassword.value,
      };

      const missing = [];
      if (!payloadData.cedula) missing.push('Cédula');
      if (!payloadData.telefono) missing.push('Teléfono');
      if (!payloadData.nombres) missing.push('Nombres');
      if (!payloadData.apellidos) missing.push('Apellidos');
      if (!payloadData.direccion) missing.push('Dirección');
      if (!payloadData.id_base) missing.push('Base de Operaciones');
      if (!payloadData.email) missing.push('Correo Electrónico');
      if (!payloadData.id_rol) missing.push('Rol');
      if (isCreating && !payloadData.password) missing.push('Contraseña');

      if (missing.length) {
        return window.notify({
          icon: 'warning',
          title: 'Campos obligatorios vacíos',
          list: [`Por favor completa: ${missing.join(', ')}.`],
        });
      }

      const btnSave = document.getElementById('btn-save-user');
      const originalHtml = btnSave.innerHTML;
      btnSave.disabled = true;
      btnSave.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';

      try {
        const res = await fetch(userForm.action, {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadData),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({
            icon: 'error',
            title: result.title || 'Verifica los datos ingresados',
            list: result.errors || [result.message || 'Error al guardar el usuario.'],
          });
        }
        if (result.usuario) upsertUserRow(result.usuario);
        if (result.stats) updateTelemetryCards(result.stats);
        userModal.hide();
        window.notify({ icon: 'success', title: result.title || 'Usuario guardado', text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo procesar la solicitud.' });
      } finally {
        btnSave.disabled = false;
        btnSave.innerHTML = originalHtml;
      }
    });

    /* ========================================================================
       MÓDULO 2: PERSONAS (/api/personas)
       ======================================================================== */
    const personaModal = document.getElementById('personaModal')
      ? new bootstrap.Modal(document.getElementById('personaModal'))
      : null;
    const personaForm = document.getElementById('persona-crud-form');
    const pId = document.getElementById('persona_id');
    const pCedula = document.getElementById('persona_cedula');
    const pTelefono = document.getElementById('persona_telefono');
    const pNombres = document.getElementById('persona_nombres');
    const pApellidos = document.getElementById('persona_apellidos');
    const pDireccion = document.getElementById('persona_direccion');
    const pBase = document.getElementById('persona_id_base');
    const personasTbody = document.getElementById('personas-tbody');
    const searchPersonas = document.getElementById('search-personas');

    [pCedula, pTelefono].forEach(enforceDigits);
    [pNombres, pApellidos].forEach(enforceLetters);

    async function loadPersonas({ silent = false } = {}) {
      try {
        const res = await fetch('/api/personas', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          personasCache = payload.personas || [];
          updateTelemetryCards({ personas: personasCache.length });
          renderPersonasTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar el listado de personas.' });
      }
    }

    function renderPersonasTable() {
      if (!personasTbody) return;
      const q = (searchPersonas?.value || '').trim().toLowerCase();
      const filtered = personasCache.filter((p) => {
        const txt = `${p.cedula_identidad} ${p.nombres} ${p.apellidos} ${p.telefono} ${p.direccion} ${p.codigo_iata} ${p.nombre_ciudad} ${p.email || ''}`.toLowerCase();
        return !q || txt.includes(q);
      });

      personasTbody.innerHTML = filtered
        .map((p) => {
          const badges = [];
          if (p.id_usuario) badges.push(`<span class="role-badge role-admin">Usuario (${escapeHtml(p.rol || 'SI')})</span>`);
          if (p.es_piloto) badges.push('<span class="status status-ok">Piloto</span>');
          if (p.es_tripulante) badges.push('<span class="status status-info">Tripulante</span>');
          if (!badges.length) badges.push('<span class="role-badge">Sin perfil asignado</span>');

          return `
            <tr>
              <td>
                <div class="fw-semibold">${escapeHtml(p.cedula_identidad)}</div>
                <small class="text-muted-aero">ID #${escapeHtml(p.id_persona)}</small>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(p.nombres)} ${escapeHtml(p.apellidos)}</div>
                <small class="text-muted-aero">${escapeHtml(p.email || 'Sin cuenta de usuario')}</small>
              </td>
              <td>
                <div>${escapeHtml(p.telefono)}</div>
                <small class="text-muted-aero text-truncate d-inline-block" style="max-width: 190px;" title="${escapeHtml(p.direccion)}">${escapeHtml(p.direccion)}</small>
              </td>
              <td><span class="base-badge"><i class="bi bi-geo-alt"></i>${escapeHtml(p.codigo_iata)} · ${escapeHtml(p.nombre_ciudad)}</span></td>
              <td><div class="d-flex flex-wrap gap-1">${badges.join('')}</div></td>
              <td class="text-end">
                <button type="button" class="btn-table-action btn-edit-persona" data-id="${p.id_persona}">
                  <i class="bi bi-pencil"></i><span>Editar</span>
                </button>
              </td>
            </tr>
          `;
        })
        .join('');

      setText('visible-personas-count', `${filtered.length} personas`);
      document.getElementById('empty-personas-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchPersonas?.addEventListener('input', () => {
      if (headerSearchInput && activeTab === 'personas') headerSearchInput.value = searchPersonas.value;
      renderPersonasTable();
    });

    document.getElementById('btn-open-create-persona')?.addEventListener('click', () => {
      personaForm.reset();
      pId.value = '';
      setText('persona-modal-eyebrow', 'Registro Maestro');
      setText('persona-modal-title-text', 'Nueva Persona');
      setText('btn-save-persona-text', 'Registrar Persona');
      personaModal.show();
    });

    personasTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-persona');
      if (!btn) return;
      const found = personasCache.find((x) => Number(x.id_persona) === Number(btn.dataset.id));
      if (!found) return;
      personaForm.reset();
      pId.value = found.id_persona;
      pCedula.value = found.cedula_identidad;
      pTelefono.value = found.telefono;
      pNombres.value = found.nombres;
      pApellidos.value = found.apellidos;
      pDireccion.value = found.direccion;
      pBase.value = found.id_base_regreso;
      setText('persona-modal-eyebrow', `Persona #${found.id_persona}`);
      setText('persona-modal-title-text', `Editar: ${found.nombres} ${found.apellidos}`);
      setText('btn-save-persona-text', 'Guardar Cambios');
      personaModal.show();
    });

    personaForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = pId.value.trim();
      const body = {
        cedula_identidad: pCedula.value.trim(),
        telefono: pTelefono.value.trim(),
        nombres: pNombres.value.trim(),
        apellidos: pApellidos.value.trim(),
        direccion: pDireccion.value.trim(),
        id_base_regreso: pBase.value,
      };
      const missing = [];
      if (!body.cedula_identidad) missing.push('Cédula');
      if (!body.telefono) missing.push('Teléfono');
      if (!body.nombres) missing.push('Nombres');
      if (!body.apellidos) missing.push('Apellidos');
      if (!body.direccion) missing.push('Dirección');
      if (!body.id_base_regreso) missing.push('Base de Regreso');
      if (missing.length) {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios vacíos', list: [`Completa: ${missing.join(', ')}.`] });
      }

      const btn = document.getElementById('btn-save-persona');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(id ? `/api/personas/${id}` : '/api/personas', {
          method: id ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Datos inválidos', list: result.errors || [result.message] });
        }
        await loadPersonas({ silent: true });
        personaModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar el registro.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    /* ========================================================================
       MÓDULO 3: ROLES (/api/roles)
       ======================================================================== */
    const roleModal = document.getElementById('roleModal')
      ? new bootstrap.Modal(document.getElementById('roleModal'))
      : null;
    const roleForm = document.getElementById('role-crud-form');
    const rId = document.getElementById('role_id');
    const rNombre = document.getElementById('role_nombre');
    const rDesc = document.getElementById('role_descripcion');
    const rolesTbody = document.getElementById('roles-tbody');
    const searchRoles = document.getElementById('search-roles');

    rNombre?.addEventListener('input', () => {
      const c = rNombre.value.toUpperCase().replace(/[^A-Z0-9_\s]/g, '');
      if (c !== rNombre.value) rNombre.value = c;
    });

    function syncRoleSelects() {
      if (uRol) {
        const curr = uRol.value;
        uRol.innerHTML =
          '<option value="">Seleccionar...</option>' +
          rolesCache.map((r) => `<option value="${r.id_rol}">${escapeHtml(r.nombre)}</option>`).join('');
        if (curr) uRol.value = curr;
      }
      if (filterRole) {
        const curr = filterRole.value;
        filterRole.innerHTML =
          '<option value="">Todos los roles</option>' +
          rolesCache.map((r) => `<option value="${escapeHtml(r.nombre)}">${escapeHtml(r.nombre)}</option>`).join('');
        if (curr) filterRole.value = curr;
      }
    }

    async function loadRoles({ silent = false } = {}) {
      try {
        const res = await fetch('/api/roles', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          rolesCache = payload.roles || [];
          updateTelemetryCards({ roles: rolesCache.length });
          syncRoleSelects();
          renderRolesTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar el catálogo de roles.' });
      }
    }

    function renderRolesTable() {
      if (!rolesTbody) return;
      const q = (searchRoles?.value || '').trim().toLowerCase();
      const filtered = rolesCache.filter((r) => `${r.nombre} ${r.descripcion || ''}`.toLowerCase().includes(q));
      rolesTbody.innerHTML = filtered
        .map(
          (r) => `
          <tr>
            <td class="text-muted-aero">#${escapeHtml(r.id_rol)}</td>
            <td><span class="role-badge ${r.nombre === 'ADMINISTRADOR' ? 'role-admin' : ''}">${escapeHtml(r.nombre)}</span></td>
            <td>${escapeHtml(r.descripcion || 'Sin descripción registrada')}</td>
            <td><span class="status status-info">${Number(r.total_usuarios || 0)} usuario(s)</span></td>
            <td class="text-end">
              <button type="button" class="btn-table-action btn-edit-role" data-id="${r.id_rol}">
                <i class="bi bi-pencil"></i><span>Editar</span>
              </button>
            </td>
          </tr>
        `
        )
        .join('');
      setText('visible-roles-count', `${filtered.length} roles`);
      document.getElementById('empty-roles-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchRoles?.addEventListener('input', () => {
      if (headerSearchInput && activeTab === 'roles') headerSearchInput.value = searchRoles.value;
      renderRolesTable();
    });

    document.getElementById('btn-open-create-role')?.addEventListener('click', () => {
      roleForm.reset();
      rId.value = '';
      setText('role-modal-eyebrow', 'Seguridad y Roles');
      setText('role-modal-title-text', 'Nuevo Rol');
      setText('btn-save-role-text', 'Crear Rol');
      roleModal.show();
    });

    rolesTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-role');
      if (!btn) return;
      const found = rolesCache.find((x) => Number(x.id_rol) === Number(btn.dataset.id));
      if (!found) return;
      roleForm.reset();
      rId.value = found.id_rol;
      rNombre.value = found.nombre;
      rDesc.value = found.descripcion || '';
      setText('role-modal-eyebrow', `Rol #${found.id_rol}`);
      setText('role-modal-title-text', `Editar Rol: ${found.nombre}`);
      setText('btn-save-role-text', 'Guardar Cambios');
      roleModal.show();
    });

    roleForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = rId.value.trim();
      const body = { nombre: rNombre.value.trim().toUpperCase(), descripcion: rDesc.value.trim() };
      if (!body.nombre) {
        return window.notify({ icon: 'warning', title: 'Campo obligatorio', text: 'Ingresa el nombre del rol.' });
      }

      const btn = document.getElementById('btn-save-role');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(id ? `/api/roles/${id}` : '/api/roles', {
          method: id ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadRoles({ silent: true });
        roleModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar el rol.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    /* ========================================================================
       MÓDULO 4: BASES OPERATIVAS (/api/bases — SIN ELIMINAR)
       ======================================================================== */
    const baseModal = document.getElementById('baseModal')
      ? new bootstrap.Modal(document.getElementById('baseModal'))
      : null;
    const baseForm = document.getElementById('base-crud-form');
    const bId = document.getElementById('base_id');
    const bCodigo = document.getElementById('base_codigo_iata');
    const bCiudad = document.getElementById('base_nombre_ciudad');
    const bAeropuerto = document.getElementById('base_nombre_aeropuerto');
    const basesTbody = document.getElementById('bases-tbody');
    const searchBases = document.getElementById('search-bases');

    bCodigo?.addEventListener('input', () => {
      const c = bCodigo.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
      if (c !== bCodigo.value) bCodigo.value = c;
    });
    enforceLetters(bCiudad);

    function syncBaseSelects() {
      const optionsHtml =
        '<option value="">Selecciona una base...</option>' +
        basesCache
          .map(
            (b) =>
              `<option value="${escapeHtml(b.id_base)}">${escapeHtml(b.codigo_iata)} — ${escapeHtml(b.nombre_ciudad)}</option>`
          )
          .join('');
      [uBase, pBase, document.getElementById('avion_id_base'), document.getElementById('vuelo_origen'), document.getElementById('vuelo_destino')].forEach(
        (sel) => {
          if (!sel) return;
          const prev = sel.value;
          sel.innerHTML = optionsHtml;
          if (prev) sel.value = prev;
        }
      );
    }

    async function loadBases({ silent = false } = {}) {
      try {
        const res = await fetch('/api/bases', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          basesCache = payload.bases || [];
          updateTelemetryCards({ bases: basesCache.length });
          syncBaseSelects();
          renderBasesTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo obtener el listado de bases.' });
      }
    }

    function renderBasesTable() {
      if (!basesTbody) return;
      const q = (searchBases?.value || '').trim().toLowerCase();
      const filtered = basesCache.filter((b) =>
        `${b.codigo_iata} ${b.nombre_ciudad} ${b.nombre_aeropuerto}`.toLowerCase().includes(q)
      );

      basesTbody.innerHTML = filtered
        .map((b) => {
          const numAviones = Number(b.total_aviones || 0);
          const numPersonas = Number(b.total_personas || 0);
          return `
            <tr data-base-id="${b.id_base}">
              <td><span class="base-badge fw-bold text-sky">${escapeHtml(b.codigo_iata)}</span></td>
              <td>
                <div class="fw-semibold">${escapeHtml(b.nombre_ciudad)}</div>
                <small class="text-muted-aero">ID #${escapeHtml(b.id_base)}</small>
              </td>
              <td>${escapeHtml(b.nombre_aeropuerto)}</td>
              <td>
                <div class="d-flex flex-wrap align-items-center gap-2">
                  <span class="status ${numAviones > 0 ? 'status-info' : 'role-badge'}">${numAviones} aeronave${numAviones === 1 ? '' : 's'}</span>
                  <span class="role-badge">${numPersonas} persona${numPersonas === 1 ? '' : 's'}</span>
                </div>
              </td>
              <td class="text-end">
                <button type="button" class="btn-table-action btn-edit-base" data-id="${b.id_base}" title="Editar base">
                  <i class="bi bi-pencil"></i><span>Editar</span>
                </button>
              </td>
            </tr>
          `;
        })
        .join('');

      setText('visible-bases-count', `${filtered.length} bases`);
      document.getElementById('empty-bases-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchBases?.addEventListener('input', () => {
      if (headerSearchInput && activeTab === 'bases') headerSearchInput.value = searchBases.value;
      renderBasesTable();
    });

    document.getElementById('btn-open-create-base')?.addEventListener('click', () => {
      baseForm.reset();
      bId.value = '';
      setText('base-modal-eyebrow', 'Bases Operativas');
      setText('base-modal-title-text', 'Nueva Base Operativa');
      setText('btn-save-base-text', 'Crear Base');
      baseModal.show();
    });

    basesTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-base');
      if (!btn) return;
      const found = basesCache.find((x) => Number(x.id_base) === Number(btn.dataset.id));
      if (!found) return;
      baseForm.reset();
      bId.value = found.id_base;
      bCodigo.value = found.codigo_iata;
      bCiudad.value = found.nombre_ciudad;
      bAeropuerto.value = found.nombre_aeropuerto;
      setText('base-modal-eyebrow', `Base Operativa #${found.id_base}`);
      setText('base-modal-title-text', `Editar Base: ${found.codigo_iata}`);
      setText('btn-save-base-text', 'Guardar Cambios');
      baseModal.show();
    });

    baseForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = bId.value.trim();
      const body = {
        codigo_iata: bCodigo.value.trim().toUpperCase(),
        nombre_ciudad: bCiudad.value.trim(),
        nombre_aeropuerto: bAeropuerto.value.trim(),
      };
      const missing = [];
      if (!body.codigo_iata) missing.push('Código IATA');
      if (!body.nombre_ciudad) missing.push('Ciudad');
      if (!body.nombre_aeropuerto) missing.push('Nombre del Aeropuerto');
      if (missing.length) {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios vacíos', list: [`Completa: ${missing.join(', ')}.`] });
      }

      const btn = document.getElementById('btn-save-base');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(id ? `/api/bases/${id}` : '/api/bases', {
          method: id ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadBases({ silent: true });
        baseModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar la base.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    /* ========================================================================
       MÓDULO 5: FLOTA DE AERONAVES (/api/aviones — 3 ESTADOS)
       ======================================================================== */
    const avionModal = document.getElementById('avionModal')
      ? new bootstrap.Modal(document.getElementById('avionModal'))
      : null;
    const avionForm = document.getElementById('avion-crud-form');
    const aId = document.getElementById('avion_id');
    const aMatricula = document.getElementById('avion_matricula');
    const aModelo = document.getElementById('avion_modelo');
    const aCapacidad = document.getElementById('avion_capacidad');
    const aBase = document.getElementById('avion_id_base');
    const aEstado = document.getElementById('avion_estado');
    const avionesTbody = document.getElementById('aviones-tbody');
    const searchAviones = document.getElementById('search-aviones');
    const filterAvionStatus = document.getElementById('filter-avion-status');

    aMatricula?.addEventListener('input', () => {
      const up = aMatricula.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (up !== aMatricula.value) aMatricula.value = up;
    });
    enforceDigits(aCapacidad);

    function syncAvionSelect() {
      const sel = document.getElementById('vuelo_avion');
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML =
        '<option value="">Selecciona aeronave...</option>' +
        avionesCache
          .map(
            (a) =>
              `<option value="${a.id_avion}">${escapeHtml(a.matricula)} · ${escapeHtml(a.modelo)} (${escapeHtml(a.estado.replace(/_/g, ' '))})</option>`
          )
          .join('');
      if (prev) sel.value = prev;
    }

    async function loadAviones({ silent = false } = {}) {
      try {
        const res = await fetch('/api/aviones', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          avionesCache = payload.aviones || [];
          if (payload.stats) updateTelemetryCards(payload.stats);
          syncAvionSelect();
          renderAvionesTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar la flota.' });
      }
    }

    function renderAvionesTable() {
      if (!avionesTbody) return;
      const q = (searchAviones?.value || '').trim().toLowerCase();
      const status = filterAvionStatus?.value || '';

      const filtered = avionesCache.filter((a) => {
        const txt = `${a.matricula} ${a.modelo} ${a.codigo_iata || ''} ${a.nombre_ciudad || ''} ${a.estado}`.toLowerCase();
        return (!q || txt.includes(q)) && (!status || a.estado === status);
      });

      const statusBadge = {
        OPERATIVO: 'status-ok',
        EN_MANTENIMIENTO: 'status-warn',
        FUERA_SERVICIO: 'status-bad',
      };

      avionesTbody.innerHTML = filtered
        .map((a) => {
          const baseLabel = a.codigo_iata ? `${a.codigo_iata}${a.nombre_ciudad ? ' · ' + a.nombre_ciudad : ''}` : 'Sin asignar';
          return `
            <tr data-avion-id="${a.id_avion}">
              <td>
                <div class="fw-bold text-sky">${escapeHtml(a.matricula)}</div>
                <small class="text-muted-aero">ID #${escapeHtml(a.id_avion)}</small>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(a.modelo)}</div>
                <small class="text-muted-aero">Aeronave comercial</small>
              </td>
              <td><span class="fw-semibold">${escapeHtml(a.capacidad_asientos)}</span> <small class="text-muted-aero">pasajeros</small></td>
              <td><span class="base-badge"><i class="bi bi-geo-alt"></i>${escapeHtml(baseLabel)}</span></td>
              <td><span class="status ${statusBadge[a.estado] || 'status-info'}">${escapeHtml(a.estado.replace(/_/g, ' '))}</span></td>
              <td class="text-end">
                <div class="d-inline-flex align-items-center gap-2">
                  <button type="button" class="btn-table-action btn-edit-avion" data-id="${a.id_avion}">
                    <i class="bi bi-pencil"></i><span>Editar</span>
                  </button>
                  <button type="button" class="btn-table-action btn-warn-soft btn-toggle-avion" data-id="${a.id_avion}">
                    <i class="bi bi-arrow-repeat"></i><span>Estado</span>
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');

      setText('visible-aviones-count', `${filtered.length} aeronaves`);
      document.getElementById('empty-aviones-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchAviones?.addEventListener('input', () => {
      if (headerSearchInput && activeTab === 'aviones') headerSearchInput.value = searchAviones.value;
      renderAvionesTable();
    });
    filterAvionStatus?.addEventListener('change', renderAvionesTable);

    document.getElementById('btn-open-create-avion')?.addEventListener('click', () => {
      avionForm.reset();
      aId.value = '';
      aEstado.value = 'OPERATIVO';
      setText('avion-modal-eyebrow', 'Flota de Aeronaves');
      setText('avion-modal-title-text', 'Nueva Aeronave');
      setText('btn-save-avion-text', 'Registrar Aeronave');
      avionModal.show();
    });

    avionesTbody?.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.btn-edit-avion');
      if (editBtn) {
        const found = avionesCache.find((x) => Number(x.id_avion) === Number(editBtn.dataset.id));
        if (!found) return;
        avionForm.reset();
        aId.value = found.id_avion;
        aMatricula.value = found.matricula;
        aModelo.value = found.modelo;
        aCapacidad.value = found.capacidad_asientos;
        aBase.value = found.id_base_asignada;
        aEstado.value = found.estado;
        setText('avion-modal-eyebrow', `Aeronave #${found.id_avion}`);
        setText('avion-modal-title-text', `Editar Aeronave: ${found.matricula}`);
        setText('btn-save-avion-text', 'Guardar Cambios');
        avionModal.show();
        return;
      }

      const toggleBtn = e.target.closest('.btn-toggle-avion');
      if (toggleBtn) {
        const found = avionesCache.find((x) => Number(x.id_avion) === Number(toggleBtn.dataset.id));
        if (!found) return;

        window.AeroSwal.fire({
          icon: 'question',
          title: `Estado de ${found.matricula}`,
          text: `Selecciona el nuevo estado operativo para ${found.modelo}:`,
          input: 'select',
          inputOptions: {
            OPERATIVO: 'OPERATIVO — Disponible para vuelos',
            EN_MANTENIMIENTO: 'EN MANTENIMIENTO — Revisión técnica',
            FUERA_SERVICIO: 'FUERA DE SERVICIO — Inactiva',
          },
          inputValue: found.estado,
          showCancelButton: true,
          confirmButtonText: 'Actualizar estado',
          cancelButtonText: 'Cancelar',
        }).then(async (result) => {
          if (!result.isConfirmed || !result.value) return;
          try {
            const res = await fetch(`/api/aviones/toggle-status/${found.id_avion}`, {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({ estado: result.value }),
            });
            const payload = await res.json();
            if (!res.ok || !payload.ok) {
              return window.notify({ icon: 'error', title: payload.title || 'Error', list: payload.errors || [payload.message] });
            }
            if (payload.avion) {
              const idx = avionesCache.findIndex((x) => Number(x.id_avion) === Number(payload.avion.id_avion));
              if (idx >= 0) avionesCache[idx] = payload.avion;
              syncAvionSelect();
              renderAvionesTable();
            }
            if (payload.stats) updateTelemetryCards(payload.stats);
            window.notify({ icon: 'success', title: payload.title, text: payload.message, toast: true });
          } catch (err) {
            window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo cambiar el estado.' });
          }
        });
      }
    });

    avionForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = aId.value.trim();
      const body = {
        matricula: aMatricula.value.trim().toUpperCase(),
        modelo: aModelo.value.trim(),
        capacidad_asientos: aCapacidad.value.trim(),
        id_base_asignada: aBase.value,
        estado: aEstado.value,
      };
      const missing = [];
      if (!body.matricula) missing.push('Matrícula');
      if (!body.modelo) missing.push('Modelo');
      if (!body.capacidad_asientos) missing.push('Capacidad');
      if (!body.id_base_asignada) missing.push('Base Asignada');
      if (missing.length) {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios vacíos', list: [`Completa: ${missing.join(', ')}.`] });
      }

      const btn = document.getElementById('btn-save-avion');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(id ? `/api/aviones/${id}` : '/api/aviones', {
          method: id ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadAviones({ silent: true });
        avionModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar la aeronave.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    /* ========================================================================
       MÓDULO 6: PILOTOS Y TRIPULANTES (/api/pilotos y /api/tripulantes)
       ======================================================================== */
    const pilotoModal = document.getElementById('pilotoModal')
      ? new bootstrap.Modal(document.getElementById('pilotoModal'))
      : null;
    const pilotoForm = document.getElementById('piloto-crud-form');
    const plEditId = document.getElementById('piloto_edit_id');
    const plPersonaSel = document.getElementById('piloto_id_persona');
    const plLicencia = document.getElementById('piloto_licencia');
    const plHoras = document.getElementById('piloto_horas');
    const pilotosTbody = document.getElementById('pilotos-tbody');
    const searchPilotos = document.getElementById('search-pilotos');

    enforceDigits(plHoras);
    plLicencia?.addEventListener('input', () => {
      const up = plLicencia.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (up !== plLicencia.value) plLicencia.value = up;
    });

    function syncPilotoSelects() {
      if (plPersonaSel) {
        plPersonaSel.innerHTML =
          '<option value="">Selecciona una persona...</option>' +
          personasSinPiloto
            .map(
              (p) =>
                `<option value="${p.id_persona}">${escapeHtml(p.nombres)} ${escapeHtml(p.apellidos)} · CC ${escapeHtml(p.cedula_identidad)} (${escapeHtml(p.codigo_iata)})</option>`
            )
            .join('');
      }
      const vueloPilotoSel = document.getElementById('vuelo_piloto');
      if (vueloPilotoSel) {
        const prev = vueloPilotoSel.value;
        vueloPilotoSel.innerHTML =
          '<option value="">Selecciona piloto...</option>' +
          pilotosCache
            .map(
              (p) =>
                `<option value="${p.id_persona}">${escapeHtml(p.nombres)} ${escapeHtml(p.apellidos)} (${escapeHtml(p.licencia_numero)})</option>`
            )
            .join('');
        if (prev) vueloPilotoSel.value = prev;
      }
    }

    async function loadPilotos({ silent = false } = {}) {
      try {
        const res = await fetch('/api/pilotos', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          pilotosCache = payload.pilotos || [];
          personasSinPiloto = payload.personas_disponibles || [];
          updateTelemetryCards({
            pilotos_total: pilotosCache.length,
            tripulantes_total: tripulantesCache.length,
          });
          syncPilotoSelects();
          renderPilotosTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar el listado de pilotos.' });
      }
    }

    function renderPilotosTable() {
      if (!pilotosTbody) return;
      const q = (searchPilotos?.value || '').trim().toLowerCase();
      const filtered = pilotosCache.filter((p) =>
        `${p.nombres} ${p.apellidos} ${p.cedula_identidad} ${p.licencia_numero} ${p.codigo_iata}`.toLowerCase().includes(q)
      );

      pilotosTbody.innerHTML = filtered
        .map(
          (p) => `
          <tr>
            <td>
              <div class="fw-semibold">${escapeHtml(p.nombres)} ${escapeHtml(p.apellidos)}</div>
              <small class="text-muted-aero">${escapeHtml(p.email || 'Sin correo asociado')}</small>
            </td>
            <td>${escapeHtml(p.cedula_identidad)}</td>
            <td><span class="role-badge role-admin">${escapeHtml(p.licencia_numero)}</span></td>
            <td><span class="fw-bold">${Number(p.horas_vuelo || 0).toLocaleString('es-CO')} h</span></td>
            <td><span class="base-badge"><i class="bi bi-geo-alt"></i>${escapeHtml(p.codigo_iata)} · ${escapeHtml(p.nombre_ciudad)}</span></td>
            <td><span class="status status-info">${Number(p.total_vuelos || 0)} vuelo(s)</span></td>
            <td class="text-end">
              <button type="button" class="btn-table-action btn-edit-piloto" data-id="${p.id_persona}">
                <i class="bi bi-pencil"></i><span>Editar</span>
              </button>
            </td>
          </tr>
        `
        )
        .join('');

      setText('visible-pilotos-count', `${filtered.length} pilotos`);
      document.getElementById('empty-pilotos-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchPilotos?.addEventListener('input', () => {
      if (headerSearchInput && activeTab === 'personal') headerSearchInput.value = searchPilotos.value;
      renderPilotosTable();
    });

    document.getElementById('btn-open-create-piloto')?.addEventListener('click', async () => {
      await loadPilotos({ silent: true });
      pilotoForm.reset();
      plEditId.value = '';
      plHoras.value = '0';
      document.getElementById('piloto-persona-group').classList.remove('d-none');
      document.getElementById('piloto-persona-readonly').classList.add('d-none');
      setText('piloto-modal-eyebrow', 'Cuerpo de Pilotos');
      setText('piloto-modal-title-text', 'Registrar Piloto');
      setText('btn-save-piloto-text', 'Registrar Piloto');
      pilotoModal.show();
    });

    pilotosTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-piloto');
      if (!btn) return;
      const found = pilotosCache.find((x) => Number(x.id_persona) === Number(btn.dataset.id));
      if (!found) return;
      pilotoForm.reset();
      plEditId.value = found.id_persona;
      document.getElementById('piloto-persona-group').classList.add('d-none');
      document.getElementById('piloto-persona-readonly').classList.remove('d-none');
      document.getElementById('piloto_nombre_display').value = `${found.nombres} ${found.apellidos} (CC ${found.cedula_identidad})`;
      plLicencia.value = found.licencia_numero;
      plHoras.value = found.horas_vuelo;
      setText('piloto-modal-eyebrow', `Piloto #${found.id_persona}`);
      setText('piloto-modal-title-text', 'Editar Licencia y Horas');
      setText('btn-save-piloto-text', 'Guardar Cambios');
      pilotoModal.show();
    });

    pilotoForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = plEditId.value.trim();
      const body = {
        id_persona: editId || plPersonaSel.value,
        licencia_numero: plLicencia.value.trim().toUpperCase(),
        horas_vuelo: plHoras.value.trim(),
      };
      if (!body.id_persona || !body.licencia_numero || body.horas_vuelo === '') {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios', text: 'Completa la persona, licencia y horas de vuelo.' });
      }
      const btn = document.getElementById('btn-save-piloto');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(editId ? `/api/pilotos/${editId}` : '/api/pilotos', {
          method: editId ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadPilotos({ silent: true });
        pilotoModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar el piloto.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    // Tripulantes
    const tripModal = document.getElementById('tripulanteModal')
      ? new bootstrap.Modal(document.getElementById('tripulanteModal'))
      : null;
    const tripForm = document.getElementById('tripulante-crud-form');
    const trEditId = document.getElementById('tripulante_edit_id');
    const trPersonaSel = document.getElementById('tripulante_id_persona');
    const trRango = document.getElementById('tripulante_rango');
    const trCert = document.getElementById('tripulante_certificado');
    const tripulantesTbody = document.getElementById('tripulantes-tbody');
    const searchTripulantes = document.getElementById('search-tripulantes');

    function syncTripulanteSelects() {
      if (trPersonaSel) {
        trPersonaSel.innerHTML =
          '<option value="">Selecciona una persona...</option>' +
          personasSinTripulante
            .map(
              (p) =>
                `<option value="${p.id_persona}">${escapeHtml(p.nombres)} ${escapeHtml(p.apellidos)} · CC ${escapeHtml(p.cedula_identidad)} (${escapeHtml(p.codigo_iata)})</option>`
            )
            .join('');
      }
      const asigTripSel = document.getElementById('asig_id_tripulante');
      if (asigTripSel) {
        const prev = asigTripSel.value;
        asigTripSel.innerHTML =
          '<option value="">Selecciona un tripulante...</option>' +
          tripulantesCache
            .map(
              (t) =>
                `<option value="${t.id_persona}">${escapeHtml(t.nombres)} ${escapeHtml(t.apellidos)} — ${escapeHtml(t.rango)}</option>`
            )
            .join('');
        if (prev) asigTripSel.value = prev;
      }
    }

    async function loadTripulantes({ silent = false } = {}) {
      try {
        const res = await fetch('/api/tripulantes', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          tripulantesCache = payload.tripulantes || [];
          personasSinTripulante = payload.personas_disponibles || [];
          updateTelemetryCards({
            pilotos_total: pilotosCache.length,
            tripulantes_total: tripulantesCache.length,
          });
          syncTripulanteSelects();
          renderTripulantesTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar el listado de tripulantes.' });
      }
    }

    function renderTripulantesTable() {
      if (!tripulantesTbody) return;
      const q = (searchTripulantes?.value || '').trim().toLowerCase();
      const filtered = tripulantesCache.filter((t) =>
        `${t.nombres} ${t.apellidos} ${t.cedula_identidad} ${t.rango} ${t.certificado_medico} ${t.codigo_iata}`
          .toLowerCase()
          .includes(q)
      );

      tripulantesTbody.innerHTML = filtered
        .map(
          (t) => `
          <tr>
            <td>
              <div class="fw-semibold">${escapeHtml(t.nombres)} ${escapeHtml(t.apellidos)}</div>
              <small class="text-muted-aero">${escapeHtml(t.email || 'Sin correo asociado')}</small>
            </td>
            <td>${escapeHtml(t.cedula_identidad)}</td>
            <td><span class="role-badge">${escapeHtml(t.rango)}</span></td>
            <td><span class="fw-semibold text-sky">${escapeHtml(t.certificado_medico)}</span></td>
            <td><span class="base-badge"><i class="bi bi-geo-alt"></i>${escapeHtml(t.codigo_iata)} · ${escapeHtml(t.nombre_ciudad)}</span></td>
            <td><span class="status status-ok">${Number(t.total_asignaciones || 0)} vuelo(s)</span></td>
            <td class="text-end">
              <button type="button" class="btn-table-action btn-edit-tripulante" data-id="${t.id_persona}">
                <i class="bi bi-pencil"></i><span>Editar</span>
              </button>
            </td>
          </tr>
        `
        )
        .join('');

      setText('visible-tripulantes-count', `${filtered.length} tripulantes`);
      document.getElementById('empty-tripulantes-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchTripulantes?.addEventListener('input', renderTripulantesTable);

    document.getElementById('btn-open-create-tripulante')?.addEventListener('click', async () => {
      await loadTripulantes({ silent: true });
      tripForm.reset();
      trEditId.value = '';
      document.getElementById('tripulante-persona-group').classList.remove('d-none');
      document.getElementById('tripulante-persona-readonly').classList.add('d-none');
      setText('tripulante-modal-eyebrow', 'Tripulación de Cabina');
      setText('tripulante-modal-title-text', 'Registrar Tripulante');
      setText('btn-save-tripulante-text', 'Registrar Tripulante');
      tripModal.show();
    });

    tripulantesTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-tripulante');
      if (!btn) return;
      const found = tripulantesCache.find((x) => Number(x.id_persona) === Number(btn.dataset.id));
      if (!found) return;
      tripForm.reset();
      trEditId.value = found.id_persona;
      document.getElementById('tripulante-persona-group').classList.add('d-none');
      document.getElementById('tripulante-persona-readonly').classList.remove('d-none');
      document.getElementById('tripulante_nombre_display').value = `${found.nombres} ${found.apellidos} (CC ${found.cedula_identidad})`;
      trRango.value = found.rango;
      trCert.value = found.certificado_medico;
      setText('tripulante-modal-eyebrow', `Tripulante #${found.id_persona}`);
      setText('tripulante-modal-title-text', 'Editar Tripulante');
      setText('btn-save-tripulante-text', 'Guardar Cambios');
      tripModal.show();
    });

    tripForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = trEditId.value.trim();
      const body = {
        id_persona: editId || trPersonaSel.value,
        rango: trRango.value.trim(),
        certificado_medico: trCert.value.trim().toUpperCase(),
      };
      if (!body.id_persona || !body.rango || !body.certificado_medico) {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios', text: 'Completa persona, rango y certificado médico.' });
      }
      const btn = document.getElementById('btn-save-tripulante');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(editId ? `/api/tripulantes/${editId}` : '/api/tripulantes', {
          method: editId ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadTripulantes({ silent: true });
        tripModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar el tripulante.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    /* ========================================================================
       MÓDULO 7: VUELOS Y ASIGNACIÓN DE TRIPULACIÓN (/api/vuelos & /api/asignaciones)
       ======================================================================== */
    const vueloModal = document.getElementById('vueloModal')
      ? new bootstrap.Modal(document.getElementById('vueloModal'))
      : null;
    const vueloForm = document.getElementById('vuelo-crud-form');
    const vId = document.getElementById('vuelo_id');
    const vCodigo = document.getElementById('vuelo_codigo');
    const vOrigen = document.getElementById('vuelo_origen');
    const vDestino = document.getElementById('vuelo_destino');
    const vFechaSal = document.getElementById('vuelo_fecha_salida');
    const vHoraSal = document.getElementById('vuelo_hora_salida');
    const vFechaLle = document.getElementById('vuelo_fecha_llegada');
    const vHoraLle = document.getElementById('vuelo_hora_llegada');
    const vAvion = document.getElementById('vuelo_avion');
    const vPiloto = document.getElementById('vuelo_piloto');
    const vEstado = document.getElementById('vuelo_estado');
    const vuelosTbody = document.getElementById('vuelos-tbody');
    const searchVuelos = document.getElementById('search-vuelos');
    const filterVueloStatus = document.getElementById('filter-vuelo-status');

    vCodigo?.addEventListener('input', () => {
      const up = vCodigo.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (up !== vCodigo.value) vCodigo.value = up;
    });

    function syncVueloSelect() {
      const asigVueloSel = document.getElementById('asig_id_vuelo');
      if (!asigVueloSel) return;
      const prev = asigVueloSel.value;
      asigVueloSel.innerHTML =
        '<option value="">Selecciona un vuelo...</option>' +
        vuelosCache
          .map(
            (v) =>
              `<option value="${v.id_vuelo}">${escapeHtml(v.codigo_vuelo)} · ${escapeHtml(v.origen_iata)} → ${escapeHtml(v.destino_iata)} (${escapeHtml(v.fecha_salida)})</option>`
          )
          .join('');
      if (prev) asigVueloSel.value = prev;
    }

    async function loadVuelos({ silent = false } = {}) {
      try {
        const res = await fetch('/api/vuelos', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          vuelosCache = payload.vuelos || [];
          const prog = vuelosCache.filter((v) => v.estado === 'PROGRAMADO').length;
          updateTelemetryCards({ vuelos: vuelosCache.length, vuelos_programados: prog });
          syncVueloSelect();
          renderVuelosTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar la programación de vuelos.' });
      }
    }

    function renderVuelosTable() {
      if (!vuelosTbody) return;
      const q = (searchVuelos?.value || '').trim().toLowerCase();
      const status = filterVueloStatus?.value || '';

      const filtered = vuelosCache.filter((v) => {
        const txt = `${v.codigo_vuelo} ${v.origen_iata} ${v.origen_ciudad} ${v.destino_iata} ${v.destino_ciudad} ${v.matricula} ${v.modelo} ${v.piloto_nombres} ${v.piloto_apellidos} ${v.estado}`.toLowerCase();
        return (!q || txt.includes(q)) && (!status || v.estado === status);
      });

      const statusBadge = {
        PROGRAMADO: 'status-info',
        EN_VUELO: 'status-warn',
        COMPLETADO: 'status-ok',
        CANCELADO: 'status-bad',
      };

      vuelosTbody.innerHTML = filtered
        .map((v) => {
          const crewCount = (v.tripulacion || []).length;
          return `
            <tr>
              <td>
                <div class="fw-bold text-sky">${escapeHtml(v.codigo_vuelo)}</div>
                <small class="text-muted-aero">ID #${escapeHtml(v.id_vuelo)}</small>
              </td>
              <td>
                <span class="route-pill" title="${escapeHtml(v.origen_ciudad)} → ${escapeHtml(v.destino_ciudad)}">
                  ${escapeHtml(v.origen_iata)}<span class="line"><i class="bi bi-airplane-fill"></i></span>${escapeHtml(v.destino_iata)}
                </span>
                <div class="small text-muted-aero">${escapeHtml(v.origen_ciudad)} → ${escapeHtml(v.destino_ciudad)}</div>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(v.fecha_salida)} · ${escapeHtml(v.hora_salida)}</div>
                <small class="text-muted-aero">Llegada: ${escapeHtml(v.fecha_llegada)} ${escapeHtml(v.hora_llegada)}</small>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(v.matricula)}</div>
                <small class="text-muted-aero">${escapeHtml(v.modelo)}</small>
              </td>
              <td>
                <div class="fw-semibold">${escapeHtml(v.piloto_nombres)} ${escapeHtml(v.piloto_apellidos)}</div>
                <small class="text-muted-aero">Cabina: ${crewCount} tripulante${crewCount === 1 ? '' : 's'}</small>
              </td>
              <td><span class="status ${statusBadge[v.estado] || 'status-info'}">${escapeHtml(v.estado.replace(/_/g, ' '))}</span></td>
              <td class="text-end">
                <div class="d-inline-flex align-items-center gap-2">
                  <button type="button" class="btn-table-action btn-edit-vuelo" data-id="${v.id_vuelo}">
                    <i class="bi bi-pencil"></i><span>Editar</span>
                  </button>
                  <button type="button" class="btn-table-action btn-warn-soft btn-status-vuelo" data-id="${v.id_vuelo}">
                    <i class="bi bi-arrow-repeat"></i><span>Estado</span>
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');

      setText('visible-vuelos-count', `${filtered.length} vuelos`);
      document.getElementById('empty-vuelos-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchVuelos?.addEventListener('input', () => {
      if (headerSearchInput && activeTab === 'vuelos') headerSearchInput.value = searchVuelos.value;
      renderVuelosTable();
    });
    filterVueloStatus?.addEventListener('change', renderVuelosTable);

    document.getElementById('btn-open-create-vuelo')?.addEventListener('click', () => {
      vueloForm.reset();
      vId.value = '';
      vEstado.value = 'PROGRAMADO';
      const today = new Date().toISOString().slice(0, 10);
      vFechaSal.value = today;
      vFechaLle.value = today;
      setText('vuelo-modal-eyebrow', 'Programación de Vuelos');
      setText('vuelo-modal-title-text', 'Programar Nuevo Vuelo');
      setText('btn-save-vuelo-text', 'Programar Vuelo');
      vueloModal.show();
    });

    vuelosTbody?.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.btn-edit-vuelo');
      if (editBtn) {
        const found = vuelosCache.find((x) => Number(x.id_vuelo) === Number(editBtn.dataset.id));
        if (!found) return;
        vueloForm.reset();
        vId.value = found.id_vuelo;
        vCodigo.value = found.codigo_vuelo;
        vOrigen.value = found.id_origen;
        vDestino.value = found.id_destino;
        vFechaSal.value = found.fecha_salida;
        vHoraSal.value = found.hora_salida;
        vFechaLle.value = found.fecha_llegada;
        vHoraLle.value = found.hora_llegada;
        vAvion.value = found.id_avion;
        vPiloto.value = found.id_piloto;
        vEstado.value = found.estado;
        setText('vuelo-modal-eyebrow', `Vuelo #${found.id_vuelo}`);
        setText('vuelo-modal-title-text', `Editar Vuelo: ${found.codigo_vuelo}`);
        setText('btn-save-vuelo-text', 'Guardar Cambios');
        vueloModal.show();
        return;
      }

      const stBtn = e.target.closest('.btn-status-vuelo');
      if (stBtn) {
        const found = vuelosCache.find((x) => Number(x.id_vuelo) === Number(stBtn.dataset.id));
        if (!found) return;
        window.AeroSwal.fire({
          icon: 'question',
          title: `Estado del vuelo ${found.codigo_vuelo}`,
          text: `Ruta ${found.origen_iata} → ${found.destino_iata}. Selecciona el nuevo estado:`,
          input: 'select',
          inputOptions: {
            PROGRAMADO: 'PROGRAMADO',
            EN_VUELO: 'EN VUELO',
            COMPLETADO: 'COMPLETADO (acredita horas al piloto)',
            CANCELADO: 'CANCELADO',
          },
          inputValue: found.estado,
          showCancelButton: true,
          confirmButtonText: 'Actualizar estado',
          cancelButtonText: 'Cancelar',
        }).then(async (result) => {
          if (!result.isConfirmed || !result.value) return;
          try {
            const res = await fetch(`/api/vuelos/${found.id_vuelo}/estado`, {
              method: 'POST',
              headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({ estado: result.value }),
            });
            const payload = await res.json();
            if (!res.ok || !payload.ok) {
              return window.notify({ icon: 'error', title: payload.title || 'Error', text: payload.message });
            }
            await loadVuelos({ silent: true });
            await loadAsignaciones({ silent: true });
            window.notify({ icon: 'success', title: payload.title, text: payload.message, toast: true });
          } catch (err) {
            window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo actualizar el estado.' });
          }
        });
      }
    });

    vueloForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = vId.value.trim();
      const body = {
        codigo_vuelo: vCodigo.value.trim().toUpperCase(),
        id_origen: vOrigen.value,
        id_destino: vDestino.value,
        fecha_salida: vFechaSal.value,
        hora_salida: vHoraSal.value,
        fecha_llegada: vFechaLle.value,
        hora_llegada: vHoraLle.value,
        id_avion: vAvion.value,
        id_piloto: vPiloto.value,
        estado: vEstado.value,
      };
      if (!body.codigo_vuelo || !body.id_origen || !body.id_destino || !body.fecha_salida || !body.hora_salida || !body.fecha_llegada || !body.hora_llegada || !body.id_avion || !body.id_piloto) {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios', text: 'Completa todos los campos de la programación del vuelo.' });
      }
      if (body.id_origen === body.id_destino) {
        return window.notify({ icon: 'warning', title: 'Ruta inválida', text: 'La base de destino debe ser distinta a la base de origen.' });
      }

      const btn = document.getElementById('btn-save-vuelo');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const res = await fetch(id ? `/api/vuelos/${id}` : '/api/vuelos', {
          method: id ? 'PUT' : 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadVuelos({ silent: true });
        await loadAsignaciones({ silent: true });
        vueloModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar el vuelo.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });

    // Asignación de Tripulación
    const asigModal = document.getElementById('asignacionModal')
      ? new bootstrap.Modal(document.getElementById('asignacionModal'))
      : null;
    const asigForm = document.getElementById('asignacion-crud-form');
    const asigOrigVuelo = document.getElementById('asig_orig_vuelo');
    const asigOrigTrip = document.getElementById('asig_orig_tripulante');
    const asigVuelo = document.getElementById('asig_id_vuelo');
    const asigTrip = document.getElementById('asig_id_tripulante');
    const asigRol = document.getElementById('asig_rol_en_vuelo');
    const asignacionesTbody = document.getElementById('asignaciones-tbody');
    const searchAsignaciones = document.getElementById('search-asignaciones');

    async function loadAsignaciones({ silent = false } = {}) {
      try {
        const res = await fetch('/api/asignaciones', { headers: { Accept: 'application/json' } });
        const payload = await res.json();
        if (res.ok && payload.ok) {
          asignacionesCache = payload.asignaciones || [];
          renderAsignacionesTable();
        }
      } catch (err) {
        if (!silent) window.notify({ icon: 'error', title: 'Error', text: 'No se pudo cargar la tripulación asignada.' });
      }
    }

    function renderAsignacionesTable() {
      if (!asignacionesTbody) return;
      const q = (searchAsignaciones?.value || '').trim().toLowerCase();
      const filtered = asignacionesCache.filter((a) =>
        `${a.codigo_vuelo} ${a.origen_iata} ${a.destino_iata} ${a.nombres} ${a.apellidos} ${a.rango} ${a.rol_en_vuelo}`
          .toLowerCase()
          .includes(q)
      );

      asignacionesTbody.innerHTML = filtered
        .map(
          (a) => `
          <tr>
            <td>
              <div class="fw-bold text-sky">${escapeHtml(a.codigo_vuelo)}</div>
              <small class="text-muted-aero">${escapeHtml(a.origen_iata)} → ${escapeHtml(a.destino_iata)}</small>
            </td>
            <td>
              <div>${escapeHtml(a.fecha_salida)}</div>
              <small class="text-muted-aero">${escapeHtml(a.hora_salida)}</small>
            </td>
            <td>
              <div class="fw-semibold">${escapeHtml(a.nombres)} ${escapeHtml(a.apellidos)}</div>
              <small class="text-muted-aero">CC ${escapeHtml(a.cedula_identidad)}</small>
            </td>
            <td>
              <div>${escapeHtml(a.rango)}</div>
              <small class="text-muted-aero">${escapeHtml(a.certificado_medico)}</small>
            </td>
            <td><span class="role-badge role-admin">${escapeHtml(a.rol_en_vuelo)}</span></td>
            <td class="text-end">
              <button type="button" class="btn-table-action btn-edit-asig" data-vuelo="${a.id_vuelo}" data-trip="${a.id_tripulante}">
                <i class="bi bi-pencil"></i><span>Reasignar / Editar</span>
              </button>
            </td>
          </tr>
        `
        )
        .join('');

      setText('visible-asignaciones-count', `${filtered.length} asignaciones`);
      document.getElementById('empty-asignaciones-state')?.classList.toggle('d-none', filtered.length > 0);
    }

    searchAsignaciones?.addEventListener('input', renderAsignacionesTable);

    document.getElementById('btn-open-create-asignacion')?.addEventListener('click', () => {
      asigForm.reset();
      asigOrigVuelo.value = '';
      asigOrigTrip.value = '';
      asigVuelo.disabled = false;
      asigRol.value = 'Sobrecargo';
      setText('asig-modal-eyebrow', 'Tripulación por Vuelo');
      setText('asig-modal-title-text', 'Asignar Tripulante a Vuelo');
      setText('btn-save-asig-text', 'Guardar Asignación');
      asigModal.show();
    });

    asignacionesTbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-edit-asig');
      if (!btn) return;
      const idV = Number(btn.dataset.vuelo);
      const idT = Number(btn.dataset.trip);
      const found = asignacionesCache.find((x) => Number(x.id_vuelo) === idV && Number(x.id_tripulante) === idT);
      if (!found) return;
      asigForm.reset();
      asigOrigVuelo.value = idV;
      asigOrigTrip.value = idT;
      asigVuelo.value = idV;
      asigVuelo.disabled = true;
      asigTrip.value = idT;
      asigRol.value = found.rol_en_vuelo;
      setText('asig-modal-eyebrow', `Vuelo ${found.codigo_vuelo}`);
      setText('asig-modal-title-text', 'Editar o Reasignar Tripulante');
      setText('btn-save-asig-text', 'Actualizar Asignación');
      asigModal.show();
    });

    asigForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const origV = asigOrigVuelo.value.trim();
      const origT = asigOrigTrip.value.trim();
      const isEdit = Boolean(origV && origT);

      const idVuelo = isEdit ? origV : asigVuelo.value;
      const idTrip = asigTrip.value;
      const rolEnVuelo = asigRol.value.trim();

      if (!idVuelo || !idTrip || !rolEnVuelo) {
        return window.notify({ icon: 'warning', title: 'Campos obligatorios', text: 'Selecciona vuelo, tripulante y rol en vuelo.' });
      }

      const btn = document.getElementById('btn-save-asignacion');
      const html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando...';
      try {
        const url = isEdit ? `/api/asignaciones/${origV}/${origT}` : '/api/asignaciones';
        const method = isEdit ? 'PUT' : 'POST';
        const body = isEdit
          ? { nuevo_id_tripulante: idTrip, rol_en_vuelo: rolEnVuelo }
          : { id_vuelo: idVuelo, id_tripulante: idTrip, rol_en_vuelo: rolEnVuelo };

        const res = await fetch(url, {
          method,
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          return window.notify({ icon: 'error', title: result.title || 'Error', list: result.errors || [result.message] });
        }
        await loadAsignaciones({ silent: true });
        await loadVuelos({ silent: true });
        asigModal.hide();
        window.notify({ icon: 'success', title: result.title, text: result.message, toast: true });
      } catch (err) {
        window.notify({ icon: 'error', title: 'Error de conexión', text: 'No se pudo guardar la asignación.' });
      } finally {
        btn.disabled = false;
        btn.innerHTML = html;
      }
    });
  });
})();
