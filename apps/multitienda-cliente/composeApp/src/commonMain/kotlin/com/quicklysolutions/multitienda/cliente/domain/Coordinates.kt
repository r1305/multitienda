package com.quicklysolutions.multitienda.cliente.domain

fun isSameAddressInput(origin: String, current: String): Boolean = origin == current

/** Misma validacion que el servidor (miscControllers.js saveAddress) y descarta 0,0, que es "sin ubicacion". */
fun isUsableCoordinate(lat: Double, lng: Double): Boolean =
    lat.isFinite() && lng.isFinite() && lat in -90.0..90.0 && lng in -180.0..180.0 && !(lat == 0.0 && lng == 0.0)

fun pinCoordinates(lat: Double, lng: Double): Pair<Double, Double>? = if (isUsableCoordinate(lat, lng)) lat to lng else null
