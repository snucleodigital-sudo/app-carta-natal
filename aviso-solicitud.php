<?php
/* Avisa por correo de que llegó una solicitud (servicios.vXX.js lo llama después de guardarla).
   El correo no lleva datos de la persona: solo el tipo y el enlace al panel. Supabase contesta una única vez
   por solicitud, así que esta dirección no sirve para mandar correos en masa. */
const DESTINO = 'hola@nucleodigital.studio';
const SUPABASE = 'https://bodwcqgqqiuprrlxlxbb.supabase.co';
const CLAVE = 'sb_publishable_eZeqB9jdPuPWMR6i7KIQZw_Bk51mswJ'; // clave pública

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
$id = $_POST['id'] ?? '';
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !is_string($id)
    || !preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/', $id)) { http_response_code(400); exit('no'); }

$c = curl_init(SUPABASE . '/rest/v1/rpc/solicitud_por_avisar');
curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10,
    CURLOPT_HTTPHEADER => ['apikey: ' . CLAVE, 'Content-Type: application/json'],
    CURLOPT_POSTFIELDS => json_encode(['sid' => $id])]);
$tipo = json_decode((string) curl_exec($c), true);
$asuntos = ['informe' => 'Nueva solicitud de informe de carta astral', 'pregunta' => 'Nueva pregunta sobre una carta',
    'consulta' => 'Nueva solicitud de consulta', 'tarot' => 'Nueva solicitud de lectura de tarot'];
if (!is_string($tipo) || !isset($asuntos[$tipo])) { http_response_code(404); exit('no'); }

$ok = mail(DESTINO, $asuntos[$tipo],
    "Alguien envió una solicitud desde la app.\n\nVer los datos y responder:\nhttps://cielo.nucleodigital.studio/solicitudes.html\n",
    ['From' => 'Nucleo Astrologico <' . DESTINO . '>', 'Content-Type' => 'text/plain; charset=utf-8'], '-f' . DESTINO);
http_response_code($ok ? 200 : 500);
echo $ok ? 'ok' : 'no';
