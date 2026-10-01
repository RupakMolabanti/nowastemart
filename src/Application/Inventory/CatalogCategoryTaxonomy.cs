namespace Supermarket.Application.Inventory;

/// <summary>
/// Canonical catalog taxonomy. Products store the parent department name only
/// (e.g. "Spices &amp; Masala"). Legacy "Parent / Subcategory" values are still
/// parsed so browse and cleanup can fold them into the parent.
/// </summary>
public static class CatalogCategoryTaxonomy
{
    public const string Separator = " / ";
    public const string General = "General";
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
        new(Other, []),
    ];

    public static string Format(string parent, string subcategory)
    {
        var p = parent.Trim();
        // Subcategories are retired — always persist the parent department only.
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
                    subcategory = string.Empty;
                    return true;
                }
            }

            parent = value;
            subcategory = string.Empty;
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
    /// Unknown / legacy free-text categories fold into Other so home tiles stay clean.
    /// </summary>
    public static string NormalizeParent(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return General;

        TryParse(raw, out var parent, out _);

        foreach (var group in Groups)
        {
            if (string.Equals(group.Name, parent, StringComparison.OrdinalIgnoreCase))
                return group.Name;
        }

        var key = parent.Trim().ToLowerInvariant();
        return key switch
        {
            "other snacks" or "other snack" or "deep snacks" or "indian snacks"
                or "namkeen" or "chips" or "papad" or "makhana" or "noodles"
                => "Snacks & Namkeen",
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
            "groceries general" or "grocery" or "grocery & staples"
                => General,
            "britannia biscuits" or "parle biscuits" or "biscuits" or "cookies" or "rusk"
                or "biscuits & bakery"
                => "Biscuits & Cookies",
            "tea/coffee" or "tea" or "coffee" or "soft drinks" or "juices" or "drinks non fizzy"
                or "fizzy drinks"
                => "Beverages",
            "bulk flour" or "deep flour" or "other flours"
                => "Atta & Flour",
            "non basmati rice"
                => "Rice",
            "cooking oil" or "other oil" or "bulk oil" or "ghee" or "bulk ghee"
                => General,
            "yoghurt" or "yogurt" or "paneer" or "milk" or "butter" or "eggs" or "egg"
                => "Dairy & Eggs",
            "other mixes" or "other ready to eats" or "instant noodles" or "ready-to-eat meals"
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
            _ => Other
        };
    }
}
