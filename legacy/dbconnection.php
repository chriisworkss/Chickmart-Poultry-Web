<?php
$host = '127.0.0.1';
$username = getenv('CHICKMART_LEGACY_DB_USER');
$password = getenv('CHICKMART_LEGACY_DB_PASSWORD');
$database = 'poultry';
if (!$username || $password === false) {
    http_response_code(503);
    exit('Configure a local throwaway database to inspect this archive.');
}
$conn = mysqli_connect($host, $username, $password, $database);
