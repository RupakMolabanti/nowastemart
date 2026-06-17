# Client Requirement Tracker

## Scope Status

| Requirement | Status | Notes |
|---|---|---|
| Owner + Customer interfaces | In progress | Backend APIs mostly ready; frontend apps pending |
| POS integration | In progress | CSV POS sales ingestion endpoint added |
| Expiry notifications + suggested discounts | Done (MVP) | Implemented via inventory rules + notifications |
| Owner can choose custom discount | In progress | Added manual override API (this update) |
| Customer sees near-expiry and damaged listings | In progress | Added damaged inventory listing support (this update) |
| Email + WhatsApp notifications | In progress | Broadcast module + in-app delivery audit added |
| AI product + nutrient assistant | In progress | AI pipeline implemented; nutrient grounding still pending |
| Product -> stores -> specific store product flow | In progress | APIs available, frontend deep-link flow pending |
| Slow-moving stock alerts to owner | Done | POS sell-through detection, daily job, owner alerts UI |
| Seasonal/time sales trends | Done | Trends API + owner dashboard charts (hour/season/day/category) |

## Execution Plan (Remaining)

1. **POS Integration Layer**
   - Build connector interfaces + scheduled sync jobs
   - Start with CSV/SFTP adapter, then POS APIs

2. **Communication Module**
   - Email (SMTP/SendGrid) + WhatsApp (Twilio/Meta)
   - Owner opt-in templates and audience targeting

3. **AI Nutrition Grounding**
   - Integrate nutrition source (USDA/OpenFoodFacts)
   - Add retrieval + citation in AI replies

4. **Advanced Owner Analytics**
   - Slow/fast movers, seasonality, time-window trends
   - Dashboard-ready aggregated endpoints

5. **Frontend Delivery**
   - Owner dashboard (Next.js)
   - Customer app (Expo RN)
