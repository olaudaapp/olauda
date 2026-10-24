-- The time zone of a group's school, which decides where its days begin and
-- end, such as when a checked task drops into the archive. It follows the
-- group's holiday region, since that is where the group said it is. Countries
-- spanning several zones take the one most of their schools are in, except
-- for the Spanish and Portuguese islands OpenHolidays names on their own.
-- Without a region, or in a country added to OpenHolidays later, the group
-- keeps Berlin's, where Olauda started.
ALTER TABLE public.groups
    ADD COLUMN time_zone text NOT NULL GENERATED ALWAYS AS (
        CASE
            WHEN holiday_subdivision LIKE 'ES-CN%' THEN 'Atlantic/Canary'
            WHEN holiday_subdivision LIKE 'PT-AC%' THEN 'Atlantic/Azores'
            WHEN holiday_subdivision LIKE 'PT-MA%' THEN 'Atlantic/Madeira'
            ELSE CASE holiday_country
                WHEN 'AD' THEN 'Europe/Andorra'
                WHEN 'AL' THEN 'Europe/Tirane'
                WHEN 'AT' THEN 'Europe/Vienna'
                WHEN 'BE' THEN 'Europe/Brussels'
                WHEN 'BG' THEN 'Europe/Sofia'
                WHEN 'BR' THEN 'America/Sao_Paulo'
                WHEN 'BY' THEN 'Europe/Minsk'
                WHEN 'CH' THEN 'Europe/Zurich'
                WHEN 'CZ' THEN 'Europe/Prague'
                WHEN 'DE' THEN 'Europe/Berlin'
                WHEN 'EE' THEN 'Europe/Tallinn'
                WHEN 'ES' THEN 'Europe/Madrid'
                WHEN 'FR' THEN 'Europe/Paris'
                WHEN 'HR' THEN 'Europe/Zagreb'
                WHEN 'HU' THEN 'Europe/Budapest'
                WHEN 'IE' THEN 'Europe/Dublin'
                WHEN 'IT' THEN 'Europe/Rome'
                WHEN 'LI' THEN 'Europe/Vaduz'
                WHEN 'LT' THEN 'Europe/Vilnius'
                WHEN 'LU' THEN 'Europe/Luxembourg'
                WHEN 'LV' THEN 'Europe/Riga'
                WHEN 'MC' THEN 'Europe/Monaco'
                WHEN 'MD' THEN 'Europe/Chisinau'
                WHEN 'MT' THEN 'Europe/Malta'
                WHEN 'MX' THEN 'America/Mexico_City'
                WHEN 'NL' THEN 'Europe/Amsterdam'
                WHEN 'PL' THEN 'Europe/Warsaw'
                WHEN 'PT' THEN 'Europe/Lisbon'
                WHEN 'RO' THEN 'Europe/Bucharest'
                WHEN 'RS' THEN 'Europe/Belgrade'
                WHEN 'SE' THEN 'Europe/Stockholm'
                WHEN 'SI' THEN 'Europe/Ljubljana'
                WHEN 'SK' THEN 'Europe/Bratislava'
                WHEN 'SM' THEN 'Europe/San_Marino'
                WHEN 'VA' THEN 'Europe/Vatican'
                WHEN 'ZA' THEN 'Africa/Johannesburg'
                ELSE 'Europe/Berlin'
            END
        END
    ) STORED;
