namespace Supermarket.Application.Inventory;

/// <summary>
/// Canonical catalog taxonomy. Products store the parent department name only.
/// </summary>
public static class CatalogCategoryTaxonomy
{
    public const string Separator = " / ";
    public const string General = "General";

    /// <summary>Legacy holding label — not part of the live taxonomy.</summary>
    public const string Other = "Other";

    public sealed record Group(string Name, IReadOnlyList<string> Subcategories);

    public static IReadOnlyList<Group> Groups { get; } =
    [
        new("Rice", []),
        new("Lentils & Pulses", []),
        new("Atta & Flour", []),
        new("Spices & Masala", []),
        new(General, []),
        new("Dry Fruits & Nuts", []),
        new("Snacks & Namkeen", []),
        new("Biscuits & Cookies", []),
        new("Ready to Eat", []),
        new("Beverages", []),
        new("Dairy & Eggs", []),
        new("Fresh Fruits & Vegetables", []),
        new("Frozen Foods", []),
        new("Sweets & Bakery", []),
        new("Personal Care", []),
        new("Household", []),
        new("Pooja Items", []),
        new("Pickles, Chutneys & Sauces", []),
        new("Cooking Oils & Ghee", []),
        new("Noodles, Pasta & Vermicelli", []),
        new("Papad, Fryums & Pani Puri", []),
        new("Breakfast & Cereals", []),
    ];

    public static bool IsKnownParent(string? name)
    {
        if (string.IsNullOrWhiteSpace(name))
            return false;
        return Groups.Any(g => string.Equals(g.Name, name.Trim(), StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>Returns the canonical department name, or null if not in the taxonomy.</summary>
    public static string? TryCanonicalize(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;
        var trimmed = raw.Trim();
        // Exact parent match
        foreach (var g in Groups)
        {
            if (string.Equals(g.Name, trimmed, StringComparison.OrdinalIgnoreCase))
                return g.Name;
        }
        // Legacy "Parent / Sub" → parent if known
        TryParse(trimmed, out var parent, out _);
        foreach (var g in Groups)
        {
            if (string.Equals(g.Name, parent, StringComparison.OrdinalIgnoreCase))
                return g.Name;
        }
        return null;
    }

    public static string RequireCanonical(string? raw)
    {
        var canon = TryCanonicalize(raw);
        if (canon is null)
            throw new InvalidOperationException(
                $"Category must be one of the catalog departments (got '{raw?.Trim()}').");
        return canon;
    }

    public static string Format(string parent, string subcategory)
    {
        var p = parent.Trim();
        if (string.IsNullOrEmpty(p))
            return General;
        return p;
    }

    public static bool TryParse(string? raw, out string parent, out string subcategory)
    {
        parent = General;
        subcategory = string.Empty;
        if (string.IsNullOrWhiteSpace(raw))
            return false;

        var value = raw.Trim();
        var idx = value.IndexOf(Separator, StringComparison.Ordinal);
        if (idx <= 0)
        {
            foreach (var group in Groups)
            {
                if (string.Equals(group.Name, value, StringComparison.OrdinalIgnoreCase))
                {
                    parent = group.Name;
                    return true;
                }
            }

            parent = value;
            return true;
        }

        parent = value[..idx].Trim();
        subcategory = value[(idx + Separator.Length)..].Trim();
        if (string.IsNullOrEmpty(parent))
            parent = General;
        return true;
    }

    /// <summary>
    /// Maps any stored Product.Category value onto a canonical parent department.
    /// Unknown / legacy free-text is left unchanged by callers that check <see cref="IsKnownParent"/>.
    /// </summary>
    public static string NormalizeParent(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return General;

        var trimmed = System.Text.RegularExpressions.Regex.Replace(raw.Trim(), @"\s*/\s*", " / ");
        if (IsKnownParent(trimmed))
            return Groups.First(g => string.Equals(g.Name, trimmed, StringComparison.OrdinalIgnoreCase)).Name;

        TryParse(trimmed, out var parent, out var sub);

        // "General / Basmati Rice" belongs in Rice, not in the General bucket.
        if (!string.IsNullOrWhiteSpace(sub))
        {
            var fromSub = MapLegacyAlias(sub);
            if (fromSub is not null)
                return fromSub;
        }

        if (IsKnownParent(parent))
            return Groups.First(g => string.Equals(g.Name, parent, StringComparison.OrdinalIgnoreCase)).Name;

        return MapLegacyAlias(parent) ?? parent;
    }

    /// <summary>Legacy free-text labels that should appear under a canonical department.</summary>
    public static string? MapLegacyAlias(string? raw)
    {
        var key = (raw ?? string.Empty).Trim().ToLowerInvariant();
        if (key.Length == 0)
            return null;

        return key switch
        {
            "other snacks" or "other snack" or "deep snacks" or "indian snacks"
                or "namkeen" or "chips" or "makhana"
                => "Snacks & Namkeen",
            "papad" or "fryums" or "pani puri" or "pani-puri" or "golgappa"
                => "Papad, Fryums & Pani Puri",
            "noodles" or "pasta" or "vermicelli" or "instant noodles"
                => "Noodles, Pasta & Vermicelli",
            "other spices" or "other masala" or "other spice" or "shan masala"
                or "mdh masala" or "everest masalas" or "masala & spices" or "spices"
                or "pattu spices" or "pattu spice"
                => "Spices & Masala",
            "pattu lentils" or "dal & pulses" or "dal" or "pulses" or "lentils"
                or "beans"
                => "Lentils & Pulses",
            "frozen snacks" or "frozen vegetables" or "frozen fruits" or "frozen paratha"
                or "deep frozen snacks" or "deep frozen paratha" or "ice cream"
                => "Frozen Foods",
            "groceries general" or "grocery" or "grocery & staples" or "other"
                => General,
            "britannia biscuits" or "parle biscuits" or "biscuits" or "cookies" or "rusk"
                or "biscuits & bakery"
                => "Biscuits & Cookies",
            "tea/coffee" or "tea" or "coffee" or "soft drinks" or "juices" or "drinks non fizzy"
                or "fizzy drinks"
                => "Beverages",
            "bulk flour" or "deep flour" or "other flours"
                => "Atta & Flour",
            "non basmati rice" or "basmati rice"
                => "Rice",
            "oms snacks" or "haldirams delhi" or "haldiram's delhi" or "kurkure" or "lays"
                or "mirch masala snacks"
                => "Snacks & Namkeen",
            "pooja products" or "incense"
                => "Pooja Items",
            "vegies" or "veggies" or "vegetables"
                => "Fresh Fruits & Vegetables",
            "deep khari and khakra" or "khakra" or "khari" or "chikki"
                => "Biscuits & Cookies",
            "deep lentils" or "other lentils"
                => "Lentils & Pulses",
            "icecream" or "ice-cream" or "frozen parathas" or "frozen entrees" or "udupi frozen entrees"
                => "Frozen Foods",
            "dosa batter" or "poha/murmura" or "poha" or "murmura"
                => "Breakfast & Cereals",
            "instant sauce mix" or "pastes" or "other pickle"
                => "Pickles, Chutneys & Sauces",
            "frozen sweets" or "desert mix" or "dessert mix"
                => "Sweets & Bakery",
            "disposables" or "utensils"
                => "Household",
            "cosmetics" or "healthcare"
                => "Personal Care",
            "cooking oil" or "other oil" or "bulk oil" or "ghee" or "bulk ghee"
                or "oil & ghee" or "oil and ghee" or "cooking oils & ghee"
                => "Cooking Oils & Ghee",
            "pickles" or "chutneys" or "pickles & chutneys" or "sauces & condiments"
                or "pickles, chutneys & sauces" or "sauces"
                => "Pickles, Chutneys & Sauces",
            "cereals" or "breakfast" or "breakfast cereals" or "corn flakes" or "oats"
                or "breakfast & cereals"
                => "Breakfast & Cereals",
            "yoghurt" or "yogurt" or "paneer" or "milk" or "butter" or "eggs" or "egg"
                => "Dairy & Eggs",
            "other mixes" or "other ready to eats" or "ready-to-eat meals"
                or "instant food & ready to eat"
                => "Ready to Eat",
            "imported sweets" or "mithai" or "sweets & desserts"
                => "Sweets & Bakery",
            "pooja & religious" or "agarbatti"
                => "Pooja Items",
            "nuts & dry fruits" or "dry fruits" or "nuts & seeds"
                => "Dry Fruits & Nuts",
            "household cleaning" or "home & kitchen" or "household essentials"
                => "Household",
            "baby care"
                => "Personal Care",
            _ => null
        };
    }
}
