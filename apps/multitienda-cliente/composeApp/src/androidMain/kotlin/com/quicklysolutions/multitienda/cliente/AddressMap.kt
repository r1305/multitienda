package com.quicklysolutions.multitienda.cliente

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.rememberCameraPositionState
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter

private val LIMA = LatLng(-12.0464, -77.0428)

@Composable
actual fun AddressMap(pin: Pair<Double, Double>?, center: Pair<Double, Double>?, enabled: Boolean, onPick: (Double, Double) -> Unit, modifier: Modifier) {
    if (!BuildConfig.HAS_MAPS_KEY) {
        Box(modifier.background(Color(0xFFEEEEEE)), contentAlignment = Alignment.Center) {
            Text("Mapa no disponible: falta configurar MAPS_API_KEY en la app.", Modifier.padding(16.dp), fontSize = 12.sp, color = Color.Gray)
        }
        return
    }
    val pick by rememberUpdatedState(onPick)
    val start = (pin ?: center)?.let { LatLng(it.first, it.second) }
    val camera = rememberCameraPositionState { position = CameraPosition.fromLatLngZoom(start ?: LIMA, if (start != null) 16f else 11f) }
    val marker = remember { MarkerState(start ?: LIMA) }
    LaunchedEffect(pin) {
        if (pin == null) return@LaunchedEffect
        val p = LatLng(pin.first, pin.second)
        marker.position = p
        camera.animate(CameraUpdateFactory.newLatLngZoom(p, maxOf(camera.position.zoom, 16f)))
    }
    LaunchedEffect(marker) {
        snapshotFlow { marker.isDragging }.drop(1).filter { !it }.collect { pick(marker.position.latitude, marker.position.longitude) }
    }
    GoogleMap(
        modifier = modifier,
        cameraPositionState = camera,
        onMapClick = { if (enabled) pick(it.latitude, it.longitude) },
    ) {
        if (pin != null) Marker(state = marker, draggable = enabled)
    }
}
