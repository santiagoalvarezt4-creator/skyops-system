-- ============================================================================
-- AeroGestión · Seed de Datos Iniciales para Entrega Final
-- Archivo idempotente: utiliza INSERT IGNORE para agregar datos reales sin
-- borrar ni sobrescribir registros existentes.
-- Contraseña de todos los usuarios sembrados: Admin123*
-- ============================================================================

USE `aero_gestion_db`;

-- 1. Asegurar roles base (sin modificar existentes)
INSERT IGNORE INTO `roles` (`id_rol`, `nombre`, `descripcion`) VALUES
(1, 'ADMINISTRADOR', 'Acceso total y gestión de usuarios y flota'),
(2, 'PILOTO', 'Consulta de vuelos asignados y horas de vuelo'),
(3, 'TRIPULANTE', 'Consulta de agenda de vuelos');

-- 2. Asegurar bases operativas base
INSERT IGNORE INTO `bases` (`id_base`, `codigo_iata`, `nombre_ciudad`, `nombre_aeropuerto`) VALUES
(1, 'BOG', 'Bogotá', 'Aeropuerto Internacional El Dorado'),
(2, 'MDE', 'Medellín', 'Aeropuerto Internacional José María Córdova'),
(3, 'CLO', 'Cali', 'Aeropuerto Internacional Alfonso Bonilla Aragón'),
(5, 'CTG', 'Cartagena', 'Aeropuerto Rafael Núñez');

-- 3. Personas adicionales (3 Tripulantes + 1 Piloto adicional)
INSERT IGNORE INTO `personas` (`id_persona`, `cedula_identidad`, `nombres`, `apellidos`, `telefono`, `direccion`, `id_base_regreso`) VALUES
(10, '300300301', 'Laura', 'Martínez Rojas', '3154001001', 'Cra. 15 # 93-40, Bogotá', 1),
(11, '300300302', 'Mateo', 'Ríos Castro', '3164001002', 'Calle 10 # 42-18, Medellín', 2),
(12, '200200202', 'Andrés', 'Valderrama Silva', '3174001003', 'Av. Poblado # 5-30, Medellín', 2),
(13, '300300303', 'Sofía', 'Herrera Mendoza', '3184001004', 'Av. Sexta # 24-12, Cali', 3);

-- 4. Usuarios correspondientes (contraseña: Admin123* cifrada con bcryptjs salt 10)
INSERT IGNORE INTO `usuarios` (`id_usuario`, `id_persona`, `email`, `password_hash`, `id_rol`, `estado`) VALUES
(10, 10, 'tripulante1@skyops.com', '$2b$10$riL03fgcS7M5wJ/Qos6RKOcshWjLJW0CJ46PcgVjmKTtYXEdrLMt2', 3, 'ACTIVO'),
(11, 11, 'tripulante2@skyops.com', '$2b$10$riL03fgcS7M5wJ/Qos6RKOcshWjLJW0CJ46PcgVjmKTtYXEdrLMt2', 3, 'ACTIVO'),
(12, 12, 'piloto2@skyops.com',     '$2b$10$riL03fgcS7M5wJ/Qos6RKOcshWjLJW0CJ46PcgVjmKTtYXEdrLMt2', 2, 'ACTIVO'),
(13, 13, 'tripulante3@skyops.com', '$2b$10$riL03fgcS7M5wJ/Qos6RKOcshWjLJW0CJ46PcgVjmKTtYXEdrLMt2', 3, 'ACTIVO');

-- 5. Pilotos adicionales (respetando piloto id_persona=2 existente)
INSERT IGNORE INTO `pilotos` (`id_persona`, `licencia_numero`, `horas_vuelo`) VALUES
(2,  'ATPL-98234', 3200),
(12, 'ATPL-77412', 2450);

-- 6. Tripulantes de cabina
INSERT IGNORE INTO `tripulantes` (`id_persona`, `rango`, `certificado_medico`) VALUES
(10, 'Jefe de Cabina',    'CM-2026-101'),
(11, 'Sobrecargo',        'CM-2026-102'),
(13, 'Auxiliar de Vuelo', 'CM-2026-103');

-- 7. Aeronaves adicionales
INSERT IGNORE INTO `aviones` (`id_avion`, `matricula`, `modelo`, `capacidad_asientos`, `id_base_asignada`, `estado`) VALUES
(1, 'HK-5340', 'Boeing 737-800', 189, 1, 'OPERATIVO'),
(2, 'HK-4982', 'Airbus A320neo', 180, 5, 'OPERATIVO'),
(4, 'HK-5510', 'Airbus A321neo', 220, 2, 'OPERATIVO');

-- 8. Vuelos distribuidos en semana actual, última quincena y último mes
INSERT IGNORE INTO `vuelos`
  (`id_vuelo`, `codigo_vuelo`, `id_origen`, `id_destino`, `fecha_salida`, `hora_salida`, `fecha_llegada`, `hora_llegada`, `id_avion`, `id_piloto`, `estado`)
VALUES
  -- Semana actual (últimos 7 días y próximos días)
  (101, 'AG-101', 1, 2, CURDATE() - INTERVAL 1 DAY, '07:00:00', CURDATE() - INTERVAL 1 DAY, '08:15:00', 1, 2,  'COMPLETADO'),
  (102, 'AG-102', 2, 5, CURDATE() - INTERVAL 3 DAY, '10:30:00', CURDATE() - INTERVAL 3 DAY, '12:00:00', 2, 12, 'COMPLETADO'),
  (103, 'AG-103', 1, 5, CURDATE(),                  '09:00:00', CURDATE(),                  '10:40:00', 1, 2,  'EN_VUELO'),
  (104, 'AG-104', 2, 1, CURDATE() + INTERVAL 1 DAY, '14:00:00', CURDATE() + INTERVAL 1 DAY, '15:10:00', 4, 2,  'PROGRAMADO'),
  (105, 'AG-105', 3, 1, CURDATE() + INTERVAL 2 DAY, '16:15:00', CURDATE() + INTERVAL 2 DAY, '17:30:00', 2, 12, 'PROGRAMADO'),

  -- Última quincena (entre 8 y 15 días atrás)
  (106, 'AG-201', 1, 3, CURDATE() - INTERVAL 9 DAY,  '06:30:00', CURDATE() - INTERVAL 9 DAY,  '07:45:00', 1, 2,  'COMPLETADO'),
  (107, 'AG-202', 5, 1, CURDATE() - INTERVAL 12 DAY, '13:00:00', CURDATE() - INTERVAL 12 DAY, '14:40:00', 2, 12, 'COMPLETADO'),
  (108, 'AG-203', 1, 2, CURDATE() - INTERVAL 14 DAY, '18:00:00', CURDATE() - INTERVAL 14 DAY, '19:15:00', 4, 2,  'COMPLETADO'),

  -- Último mes (entre 16 y 30 días atrás)
  (109, 'AG-301', 1, 5, CURDATE() - INTERVAL 21 DAY, '08:00:00', CURDATE() - INTERVAL 21 DAY, '09:45:00', 1, 12, 'COMPLETADO'),
  (110, 'AG-302', 3, 2, CURDATE() - INTERVAL 26 DAY, '11:20:00', CURDATE() - INTERVAL 26 DAY, '12:30:00', 4, 2,  'COMPLETADO');

-- 9. Asignaciones de tripulación para los vuelos
INSERT IGNORE INTO `asignacion_tripulacion` (`id_vuelo`, `id_tripulante`, `rol_en_vuelo`) VALUES
  (101, 10, 'Jefe de Cabina'),
  (101, 11, 'Sobrecargo'),
  (102, 10, 'Jefe de Cabina'),
  (102, 13, 'Auxiliar de Vuelo'),
  (103, 10, 'Jefe de Cabina'),
  (103, 11, 'Sobrecargo'),
  (104, 10, 'Jefe de Cabina'),
  (104, 13, 'Auxiliar de Vuelo'),
  (105, 11, 'Sobrecargo'),
  (105, 13, 'Auxiliar de Vuelo'),
  (106, 10, 'Jefe de Cabina'),
  (107, 11, 'Sobrecargo'),
  (108, 10, 'Jefe de Cabina'),
  (108, 13, 'Auxiliar de Vuelo'),
  (109, 11, 'Sobrecargo'),
  (110, 10, 'Jefe de Cabina');
