package com.quicklysolutions.multitienda.cliente

import com.quicklysolutions.multitienda.cliente.data.ApiClient
import com.quicklysolutions.multitienda.cliente.data.ApiException
import com.quicklysolutions.multitienda.cliente.data.ApiJson
import com.quicklysolutions.multitienda.cliente.data.MultitiendaApi
import com.quicklysolutions.multitienda.cliente.domain.isSameAddressInput
import com.quicklysolutions.multitienda.cliente.domain.isUsableCoordinate
import com.quicklysolutions.multitienda.cliente.domain.pinCoordinates
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandler
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class AddressLocationTest {
    private val json = headersOf(HttpHeaders.ContentType, "application/json")

    private fun api(handler: MockRequestHandler) =
        MultitiendaApi(ApiClient(HttpClient(MockEngine(handler)), "https://x.com/api/", { "tok" }))

    private fun HttpRequestData.bodyJson(): JsonObject = ApiJson.parseToJsonElement((body as TextContent).text).jsonObject

    @Test
    fun parsesSuggestionsAndSendsQueryWithBias() = runTest {
        var seen: HttpRequestData? = null
        val list = api { req ->
            seen = req
            respond("""[{"place_id":"ChIJabc","description":"Av. Lima 123, Lima","main_text":"Av. Lima 123","secondary_text":"Lima"},{"place_id":"ChIJdef","description":"Jr. Uno"}]""", HttpStatusCode.OK, json)
        }.addressSuggestions("Av. Lima", -12.05, -77.04)
        assertEquals("https://x.com/api/address-suggestions", seen!!.url.toString())
        assertEquals("Av. Lima", seen.bodyJson()["query"]!!.jsonPrimitive.content)
        assertEquals("-12.05", seen.bodyJson()["latitude"]!!.jsonPrimitive.content)
        assertEquals(2, list.size)
        assertEquals("ChIJabc", list[0].placeId)
        assertEquals("Av. Lima 123", list[0].mainText)
        assertEquals("", list[1].secondaryText)
    }

    @Test
    fun suggestionsQueryIsCappedAndBiasOptional() = runTest {
        var seen: HttpRequestData? = null
        api { req -> seen = req; respond("[]", HttpStatusCode.OK, json) }.addressSuggestions("x".repeat(500), null, null)
        val body = seen!!.bodyJson()
        assertEquals(120, body["query"]!!.jsonPrimitive.content.length)
        assertFalse(body.containsKey("latitude"))
    }

    @Test
    fun placeCoordinatesParsesMysqlStyleNumbers() = runTest {
        val p = api { respond("""{"latitude":"-12.0464","longitude":-77.0428,"address":"Lima"}""", HttpStatusCode.OK, json) }.placeCoordinates("ChIJabc")!!
        assertEquals(-12.0464, p.latitude)
        assertEquals(-77.0428, p.longitude)
        assertEquals("Lima", p.address)
    }

    @Test
    fun placeCoordinatesIsNullOn404ButFailsOnServerError() = runTest {
        assertNull(api { respond("""{"error":"Lugar no encontrado"}""", HttpStatusCode.NotFound, json) }.placeCoordinates("ChIJabc"))
        assertFailsWith<ApiException> { api { respond("""{"error":"x"}""", HttpStatusCode.BadGateway, json) }.placeCoordinates("ChIJabc") }
    }

    @Test
    fun saveAddressSendsLatitudeAndLongitude() = runTest {
        var seen: HttpRequestData? = null
        val saved = api { req ->
            seen = req
            respond("""{"id":"9","address":"Av. Lima 123","house":"3","tag":"Casa","latitude":"-12.04640000","longitude":"-77.04280000"}""", HttpStatusCode.OK, json)
        }.saveAddress("Av. Lima 123", "3", "Casa", -12.0464, -77.0428)
        val body = seen!!.bodyJson()
        assertEquals("https://x.com/api/save-address", seen.url.toString())
        assertEquals("-12.0464", body["latitude"]!!.jsonPrimitive.content)
        assertEquals("-77.0428", body["longitude"]!!.jsonPrimitive.content)
        assertEquals(9, saved.id)
        assertEquals(-12.0464, saved.latitude)
        assertEquals(-77.0428, saved.longitude)
    }

    @Test
    fun coordinateValidationMatchesServerRanges() {
        assertTrue(isUsableCoordinate(-12.0464, -77.0428))
        assertTrue(isUsableCoordinate(90.0, 180.0))
        assertFalse(isUsableCoordinate(90.1, 0.0))
        assertFalse(isUsableCoordinate(0.0, -180.5))
        assertFalse(isUsableCoordinate(0.0, 0.0))
        assertFalse(isUsableCoordinate(Double.NaN, 10.0))
    }

    @Test
    fun pinDefinesCoordinatesOnlyWhenUsable() {
        assertEquals(-12.0464 to -77.0428, pinCoordinates(-12.0464, -77.0428))
        assertNull(pinCoordinates(0.0, 0.0))
        assertNull(pinCoordinates(91.0, -77.0))
        assertNull(pinCoordinates(Double.NaN, -77.0))
    }

    @Test
    fun reverseGeocodeSendsPinCoordinates() = runTest {
        var seen: HttpRequestData? = null
        val text = api { req -> seen = req; respond("\"Av. Lima 123, Lima\"", HttpStatusCode.OK, json) }.coordinateToAddress(-12.0464, -77.0428)
        assertEquals("https://x.com/api/coordinate-to-address", seen!!.url.toString())
        assertEquals("-12.0464", seen.bodyJson()["lat"]!!.jsonPrimitive.content)
        assertEquals("-77.0428", seen.bodyJson()["lng"]!!.jsonPrimitive.content)
        assertEquals("Av. Lima 123, Lima", text)
    }

    @Test
    fun staleAsyncResultIsDiscardedWhenTextChanged() {
        assertTrue(isSameAddressInput("Av. Lima", "Av. Lima"))
        assertFalse(isSameAddressInput("Av. Lima", "Av. Lima 1"))
    }
}
