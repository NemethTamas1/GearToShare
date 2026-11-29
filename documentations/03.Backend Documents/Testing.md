# Testing

> **Kapcsolódó dokumentumok:** [Gears](./Gears/03.BuisnessLogic.md) · [Rentals](./Rentals/03.BusinessLogic.md)

## Teszt-réteg — Feature tesztek (PHPUnit)

A projekt PHPUnit-ot használ (nem Pest), class-alapú, test_ prefixű metódusnevekkel.

## Futtatás CI-ban

A tesztek minden pull requesten és a `dev`/`main` ágra érkező push-on automatikusan lefutnak GitHub Actions alatt (`backend.yml`, `test` job). A `test` check kötelező a `dev` ág védelmében. Részletek: a CI/CD dokumentáció (Program documentations mappa).

## Közös teszt-infrastruktúra — `TestCase` segéd-metódusok

```php
private function frontendHeaders(): array
{
    return [
        'Origin' => 'http://localhost',
        'Accept' => 'application/json',
    ];
}

protected function getAsFrontend(string $uri) { /* ... */ }
protected function postAsFrontend(string $uri, array $data = []) { /* ... */ }
protected function putAsFrontend(string $uri, array $data = []) { /* ... */ }
protected function patchAsFrontend(string $uri, array $data = []) { /* ... */ }
protected function deleteAsFrontend(string $uri) { /* ... */ }
```

Mind az öt metódus a `frontendHeaders()`-t használja, így a fejléc-összeállítás egyetlen helyen van.

**Miért kell ez:** a Sanctum `statefulApi()` middleware csak akkor kapcsolja be a session-kezelést, ha a kérés "frontendről érkezőnek" ismeri fel magát (`Origin` fejléc alapján, összevetve a `SANCTUM_STATEFUL_DOMAINS`-szel). A PHPUnit teszt-kliens alapból nem küld ilyen fejlécet, enélkül `Session store not set on request` hibát kapnánk.

Az `Accept: application/json` külön szükséges: enélkül egy nem-hitelesített kérés a védett route-okra nem tiszta `401` JSON választ ad, hanem a Laravel megpróbál egy `login` nevű route-ra redirectelni, ami nincs a projektben, és ez egy másodlagos `RouteNotFoundException`-t dob.

## `GearTest.php`

| Teszt | Mit ellenőriz |
|---|---|
| `test_authenticated_user_can_create_hand_tool_gear` | Sikeres létrehozás → 201, `assertDatabaseHas` a helyes `user_id`-ra |
| `test_guest_cannot_create_gear` | Bejelentkezés nélkül → 401 |
| `test_gear_creation_fails_without_required_fields` | Üres payload → 422 |
| `test_cordless_gear_requires_battery_capacity` | `cordless`, hiányzó `battery_capacity_mah` → 422 |
| `test_hand_tool_gear_rejects_foreign_category_attributes` | `hand_tool`-nál küldött `power_w` → 422 (`prohibited_unless`) |
| `test_owner_can_update_own_gear` | Tulajdonos módosítja a saját gear-jét → 200 |
| `test_non_owner_cannot_update_gear` | Idegen user → 403, az adat változatlan |
| `test_owner_can_delete_own_gear` | Tulajdonos törli a sajátját → 204, a rekord eltűnik |
| `test_non_owner_cannot_delete_gear` | Idegen user → 403, a rekord megmarad |
| `test_user_sees_only_own_gears_including_drafts` | `GET /api/my/gears`: csak a saját gear-ek (draft is), idegen gear nem szerepel |
| `test_guest_cannot_list_own_gears` | `GET /api/my/gears` bejelentkezés nélkül → 401 |
| `test_owner_can_change_gear_status` | `PATCH /api/gears/{gear}/status` tulajdonosnak → 200, a státusz módosul |
| `test_non_owner_cannot_change_gear_status` | Idegen user → 403, a státusz változatlan |
| `test_gear_status_rejects_invalid_value` | Érvénytelen érték (`rented`) → 422 |
| `test_gear_is_rented_when_accepted_rental_covers_today` | `accepted` bérlés, ami a mai napot fedi → `GET /api/gears` válaszában `is_rented = true` |
| `test_gear_is_not_rented_when_rental_is_only_pending` | Csak `pending` kérelem → `is_rented = false` |
| `test_gear_is_not_rented_when_accepted_rental_is_in_the_future` | Jövőbeli `accepted` bérlés → `is_rented = false` |

### Foglaltság (`is_rented`)

A `GET /api/gears` minden gear mellé egy számított `is_rented` mezőt ad, amit a `withExists` egyetlen allekérdezéssel számol (nincs N+1). Egy gear **foglalt**, ha van hozzá `accepted` vagy `active` bérlés, aminek az időszaka a mai napot lefedi. A `pending` kérelem nem számít. A gear `status` mezője ettől független: az a tulajdonos szándékát fejezi ki, a foglaltság a `rentals` táblából élőben számolódik.

## `RentalTest.php`

| Teszt | Mit ellenőriz |
|---|---|
| `test_authenticated_user_can_create_rental_request` | Sikeres bérlési igény → 201, `pending` státusszal |
| `test_guest_cannot_create_rental_request` | Bejelentkezés nélkül → 401 |
| `test_owner_cannot_rent_own_gear` | Tulajdonos nem bérelheti a saját eszközét → 422 |
| `test_rental_creation_fails_without_required_fields` | Üres payload → 422 |
| `test_rental_total_price_is_calculated_from_gear_price_and_days` | A `total_price` a `price_per_day × napok` szorzatából számolódik, foglaláskor rögzül |
| `test_owner_can_accept_pending_rental` | Gear tulajdonosa elfogadhatja a függő kérelmet → 200 |
| `test_owner_can_reject_pending_rental` | Gear tulajdonosa elutasíthatja → 200 |
| `test_renter_cannot_change_own_rental_status` | A bérlő nem módosíthatja a saját kérelme státuszát → 403 |
| `test_unrelated_user_cannot_change_rental_status` | Sem tulajdonos, sem bérlő nem lehet → 403 |
| `test_owner_cannot_change_status_of_non_pending_rental` | Már `accepted` státuszú rekord nem módosítható újra → 422 |
| `test_rental_status_rejects_invalid_value` | Érvénytelen érték (`active`) → 422, csak `accepted`/`rejected` engedett |
| `test_renter_sees_address_and_owner_phone_after_acceptance` | A bérlő a címet és a tulajdonos telefonját látja → 200 |
| `test_owner_sees_renter_phone_but_no_address_after_acceptance` | A tulajdonos a bérlő telefonját látja, címet nem |
| `test_contact_is_hidden_while_rental_is_pending` | `pending` állapotban nincs `contact` |
| `test_unrelated_user_cannot_view_rental` | Idegen user → 403 |
| `test_guest_cannot_view_rental` | Vendég → 401 |
| `test_accepting_a_rental_generates_handover_token` | Elfogadáskor generálódik a token |
| `test_owner_sees_handover_token` | A tulajdonos látja a tokent |
| `test_renter_does_not_see_handover_token` | A bérlő nem látja a tokent |
| `test_renter_can_confirm_handover_with_valid_token` Jó tokennel → 200 és `redirect_url`. A bérlés `accepted` marad, a `barion_payment_id` kitöltődik, a token megmarad, a `handover_confirmed_at` null |
| `test_confirm_handover_rejects_wrong_token` | Rossz token → 422, a státusz marad `accepted` |
| `test_owner_cannot_confirm_handover` | A tulajdonos nem erősítheti meg → 403 |
| `test_confirm_handover_returns_502_when_payment_start_fails` | Hibázó fizetési szolgáltatónál (`startPayment` kivételt dob) → 502, a bérlés `accepted`, a token megvan, a `barion_payment_id` null |
| `test_complete_payment_is_idempotent` | Másodszor ugyanazzal a tokennel → 422 |
| `test_renter_sees_own_rental_in_myrentals` | A bérlő látja a saját bérlését a `GET /api/myrentals` listában |
| `test_complete_payment_fails_when_payment_is_not_paid` | `isPaid` hamis → 422, a bérlés `accepted`, a token megmarad (újrapróbálható) |
| `test_owner_sees_rental_received_on_own_gear_in_myrentals` | A tulajdonos látja a saját gear-jére érkezett bérlést |
| `test_unrelated_user_sees_empty_myrentals` | Idegen user üres listát kap |
| `test_guest_cannot_list_myrentals` | Vendég → 401 |
| `test_renter_sees_own_rental_in_myrentals` | A bérlő látja a saját bérlését a `GET /api/myrentals` listában |
| `test_owner_sees_rental_received_on_own_gear_in_myrentals` | A tulajdonos látja a saját gear-jére érkezett bérlést |
| `test_unrelated_user_sees_empty_myrentals` | Idegen user üres listát kap |
| `test_guest_cannot_list_myrentals` | Vendég → 401 |

## `CompleteExpiredRentalsTest.php`

| Teszt | Mit ellenőriz |
|---|---|
| `test_active_rental_past_end_date_becomes_completed` | A múltbeli `end_date`-jű `active` bérlés `completed` lesz |
| `test_active_rental_ending_today_stays_active` | Az `end_date` napján a bérlés még `active` marad |
| `test_accepted_rental_is_not_completed_even_if_expired` | Sosem átvett (`accepted`) bérlés nem záródik le |

## `RatingTest.php`

| Teszt | Mit ellenőriz |
|---|---|
| `test_renter_can_rate_owner_after_completed_rental` | Lezárt bérlés után a bérlő értékelheti a tulajdonost → 201, a `rater_id`/`rated_id` helyes |
| `test_owner_can_rate_renter_after_completed_rental` | A tulajdonos értékelheti a bérlőt → 201 |
| `test_unrelated_user_cannot_rate` | Sem tulajdonos, sem bérlő → 403 |
| `test_cannot_rate_non_completed_rental` | `active` állapotú bérlés nem értékelhető → 422 |
| `test_cannot_rate_same_rental_twice` | Ugyanaz a fél kétszer nem értékelheti ugyanazt a bérlést → 422 |
| `test_rating_rejects_invalid_score` | `0`, `6`, nem szám → 422 |
| `test_guest_cannot_rate` | Bejelentkezés nélkül → 401 |
| `test_received_ratings_returns_average_and_count_for_current_user_only` | A `GET /api/myratings` csak a nekem szóló értékeléseket adja, helyes átlaggal és darabszámmal |

### Fizetési tesztek: miért a `FakePaymentGateway`

A `RentalTest` a bérlési logikát teszteli, nem a Bariont. A `phpunit.xml` `PAYMENT_DRIVER=fake` értéke a `.env`-nél erősebb, ezért teszt alatt az `AppServiceProvider` mindig a `FakePaymentGateway`-t köti be, és valódi hálózati hívás nincs.

A hibaágakat a tesztben felülírt bindinggal érjük el: a `$this->app->bind(PaymentGateway::class, ...)` egy névtelen osztályt ad, amely kivételt dob (`startPayment`) vagy `false`-t ad (`isPaid`). A bind a kérés **előtt** áll, mert a container a kérés pillanatában oldja fel az interfészt. Így bizonyítható, hogy:

- fizetés ellenőrzése nélkül a bérlés nem lesz `active`,
- a szolgáltató hibája `502`, nem `500`,
- hiba esetén a bérlés és a token érintetlen, a bérlő újrapróbálhatja.

A `BarionPaymentGateway` saját tesztjei külön fájlban vannak (`BarionPaymentGatewayTest`, `Http::fake()`).


### Teszt-segéd: `completedRental()`

A `RatingTest` minden esete egy lezárt bérlésből indul, ezért egy privát segéd állítja elő: két user (tulajdonos, bérlő), egy gear és egy `completed` státuszú rental, amit tömbként ad vissza (`[$owner, $renter, $rental]`). A tesztek PHP destrukturálással bontják szét (`[$owner, $renter, $rental] = $this->completedRental();`), és csak a szükséges elemeket veszik fel (`[, $renter, $rental]`).

### A `completed` állapot csak teszt-adat

A `RentalFactory::completed()` közvetlenül `completed` rekordot állít elő. A valódi alkalmazásban a `completed` állapotba **jelenleg semmi nem juttat el** egy bérlést: az `accepted → active` átmenet már működik (QR-token, mock fizetéssel), de az `active → completed` (időzített lezárás) még nincs implementálva. Ezért az értékelés leadása a felületről egyelőre nem végigvihető, a lánc tesztelését a factory végzi.

### Kettős védelem a dupla értékelés ellen

A második értékelés ellen két szinten van védelem: a `RatingController` `422`-t ad, és a `ratings` tábla `(rental_id, rater_id)` egyedi kulcsa adatbázis szinten is megakadályozza. A `test_cannot_rate_same_rental_twice` az első szintet ellenőrzi. Ha a controller-ellenőrzés hibázna, az egyedi kulcs `500`-at okozna `422` helyett, ez a teszt ezt az esetet fogja meg.

## BarionPaymentGatewayTest

A `BarionPaymentGateway` osztály tesztjei. Valódi hálózati hívás nincs: a `Http::fake()` hamis Barion-választ ad, a gateway-t közvetlenül példányosítjuk (`new BarionPaymentGateway('http://barion.test', 'teszt-kulcs', 'teszt@mail.hu')`), így a teszt nem függ a `PAYMENT_DRIVER` beállítástól.

| Teszt | Mit bizonyít |
|---|---|
| `test_start_payment_returns_payment_id_and_gateway_url` | A válaszból jól olvassa a `PaymentId`-t és a `GatewayUrl`-t |
| `test_start_payment_sends_correct_request` | A kimenő kérés helyes: `Currency` = `HUF`, `Total` egész szám, `POSKey` a konstruktoré (`Http::assertSent`) |
| `test_start_payment_throws_when_barion_returns_error` | Hibás Barion-válasznál (`401`) `RuntimeException` |
| `test_is_paid_returns_true_when_status_is_succeeded` | Csak a `Succeeded` státusz jelent fizetettet |
| `test_is_paid_returns_false_when_status_is_prepared` | `Prepared` esetén nem fizetett |
| `test_is_paid_returns_false_when_status_is_canceled` | `Canceled` esetén nem fizetett |
| `test_is_paid_returns_false_when_barion_returns_server_error` | Barion hiba (`500`) esetén nem fizetett (biztonságos irány) |

A teljes backend tesztszám: **69**.

A bérlési logika tesztjei (`RentalTest`) a `FakePaymentGateway`-t használják: a `phpunit.xml` `PAYMENT_DRIVER=fake` értéke a `.env`-nél erősebb, ezért teszt alatt soha nem fut valódi Barion-hívás. A valódi sandboxot kézzel, teszt kártyákkal próbáljuk ki.

## Nyitott, még nem lefedett terület

- `GET /api/rentals/incoming`: nincs feature tesztje (lényeg: csak a saját gear-jeimre érkezett, `pending` kérelmek szerepelnek benne)
- `RentalController::index`/`destroy`: nincs route, tudatosan nincs elérve
- Az `accepted → active` átmenet fizetés nélkül (mock) működik, a Barion-integráció nyitott
- Az `rentals:complete-expired` parancs napi ütemezése be van állítva, de a stagingen nincs futó ütemező (`schedule:run`), ott kézzel hívható
- A `pending` kérelem automatikus lejárata (timeout): nyitott üzleti döntés
- A publikus `GET /api/gears` szűrése: nincs teszt arra, hogy a `draft`/`unavailable` gear nem jelenik meg a nyilvános listában
- Frontend oldali tesztelés (Playwright): tudatosan elhalasztva