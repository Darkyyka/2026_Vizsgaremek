$baseUrl = "http://localhost:5000/api"
$testsPassed = 0
$testsFailed = 0

function Assert-Endpoint {
    param(
        [string]$Name,
        [string]$Url,
        [string]$Method = "GET",
        [object]$Body = $null,
        [int]$ExpectedStatus = 200
    )

    try {
        $params = @{
            Uri = $Url
            Method = $Method
            ContentType = "application/json; charset=utf-8"
            UseBasicParsing = $true
            ErrorAction = "Stop"
        }
        if ($Body) {
            $params.Body = ($Body | ConvertTo-Json -Depth 5)
        }

        $response = Invoke-WebRequest @params
        if ($response.StatusCode -eq $ExpectedStatus) {
            Write-Host "[PASS] $Name (HTTP $($response.StatusCode))" -ForegroundColor Green
            $script:testsPassed++
            return $response.Content | ConvertFrom-Json
        } else {
            Write-Host "[FAIL] ${Name}: Expected $ExpectedStatus, got $($response.StatusCode)" -ForegroundColor Red
            $script:testsFailed++
            return $null
        }
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        if ($statusCode -eq $ExpectedStatus) {
            Write-Host "[PASS] $Name (Expected error HTTP $statusCode)" -ForegroundColor Green
            $script:testsPassed++
            return $null
        } else {
            Write-Host "[FAIL] ${Name}: $_" -ForegroundColor Red
            $script:testsFailed++
            return $null
        }
    }
}

Write-Host "=== AUTOMATIZÁLT API INTEGRÁCIÓS TESZT ===" -ForegroundColor Cyan

# 1. Health ellenőrzés
Assert-Endpoint -Name "Health Check" -Url "$baseUrl/health"

# 2. Szolgáltatások listázása
$services = Assert-Endpoint -Name "Get Services" -Url "$baseUrl/services"
Write-Host "   -> Talált szolgáltatások száma: $($services.Count)" -ForegroundColor Gray

# 3. Sofőrök listázása
$drivers = Assert-Endpoint -Name "Get Drivers" -Url "$baseUrl/drivers"
Write-Host "   -> Talált sofőrök száma: $($drivers.Count)" -ForegroundColor Gray

# 4. Mentőautók listázása
$trucks = Assert-Endpoint -Name "Get Tow Trucks" -Url "$baseUrl/trucks"
Write-Host "   -> Talált teherautók száma: $($trucks.Count)" -ForegroundColor Gray

# 5. Mentési kérések listázása
$requests = Assert-Endpoint -Name "Get All Requests" -Url "$baseUrl/requests"
Write-Host "   -> Talált aktív mentések száma: $($requests.Count)" -ForegroundColor Gray

# 6. Egyedi kérés lekérése
Assert-Endpoint -Name "Get Request REC-8241" -Url "$baseUrl/requests/REC-8241"

# 7. Bejelentkezés teszt (Admin)
$loginAdmin = Assert-Endpoint -Name "Auth Login (Admin)" -Url "$baseUrl/auth/login" -Method "POST" -Body @{
    username = "admin"
    password = "admin123"
}
Write-Host "   -> Bejelentkezve mint: $($loginAdmin.fullName) ($($loginAdmin.role))" -ForegroundColor Gray

# 8. Bejelentkezés teszt (Hibás jelszó -> 401 Unauthorized)
Assert-Endpoint -Name "Auth Login (Invalid Password)" -Url "$baseUrl/auth/login" -Method "POST" -Body @{
    username = "admin"
    password = "rosszjelszo"
} -ExpectedStatus 401

# 9. Új mentési kérés létrehozása
$newRescue = Assert-Endpoint -Name "Create New Rescue Request" -Url "$baseUrl/requests" -Method "POST" -Body @{
    clientName = "Teszt Elek"
    clientPhone = "+36 70 675 1503"
    clientEmail = "teszt@flashrescue.hu"
    vehicleType = "Személyautó"
    vehiclePlate = "TST-999"
    problemTypeCode = "FLATBED_TOW"
    problemDescription = "Automata teszt általi mentés"
    pickupAddress = "8900 Zalaegerszeg, Kossuth Lajos u. 1."
    pickupLat = 46.8417
    pickupLng = 16.8416
    dropoffAddress = "8900 Zalaegerszeg, Zrínyi u. 10."
    dropoffLat = 46.8400
    dropoffLng = 16.8450
    estimatedKm = 5
    estimatedCost = 24250
    isUrgent = $false
} -ExpectedStatus 201

$newId = $newRescue.id
Write-Host "   -> Létrejött új mentés kódja: $newId" -ForegroundColor Gray

# 10. Beteg sofőr beosztása mentésre (Hibaellenőrzés: 400 Bad Request kell legyen!)
# Tóth Gábor (id: 4) Betegállományban van
Assert-Endpoint -Name "Assign Sick Driver (Must Reject with 400)" -Url "$baseUrl/requests/$newId/assign" -Method "PUT" -Body @{
    driverId = 4
    truckId = 1
} -ExpectedStatus 400

# 11. Szabad sofőr beosztása (Németh Zoltán id: 2)
Assert-Endpoint -Name "Assign Available Driver" -Url "$baseUrl/requests/$newId/assign" -Method "PUT" -Body @{
    driverId = 2
    truckId = 2
} -ExpectedStatus 200

# 12. Státusz frissítése: Mentőautó úton (OnWay)
Assert-Endpoint -Name "Update Status to OnWay" -Url "$baseUrl/requests/$newId/status" -Method "PUT" -Body @{
    status = "OnWay"
    notes = "A mentőautó elindult a helyszínre"
} -ExpectedStatus 200

# 13. Sürgősség átbillentése (Diszpécser felülbírálat)
Assert-Endpoint -Name "Toggle Urgency" -Url "$baseUrl/requests/$newId/urgency" -Method "PUT" -Body @{
    isUrgent = $true
} -ExpectedStatus 200

# 14. Teszt rekord törlése
Assert-Endpoint -Name "Delete Test Request" -Url "$baseUrl/requests/$newId" -Method "DELETE" -ExpectedStatus 204

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "TESZT EREDMÉNYEK: Sikeres: $script:testsPassed | Hibás: $script:testsFailed" -ForegroundColor $(if ($script:testsFailed -eq 0) { "Green" } else { "Red" })
