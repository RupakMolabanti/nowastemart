namespace Supermarket.Application.Inventory;

/// <summary>
/// Canonical catalog taxonomy. Products store "{Parent}" or "{Parent} / {Subcategory}".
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
        new(General,
        [
            "Oil & Ghee",
            "Sugar & Jaggery",
            "Salt",
            "Pickles & Chutneys",
            "Sauces & Condiments",
            "Baking"
        ]),
        new("Dry Fruits & Nuts", []),
        new("Snacks & Namkeen",
        [
            "Namkeen",
            "Chips",
            "Snacks",
            "Noodles"
        ]),
        new("Biscuits & Cookies", []),
        new("Ready to Eat", []),
        new("Beverages",
        [
            "Tea & Coffee",
            "Juices",
            "Soft Drinks"
        ]),
        new("Dairy & Eggs",
        [
            "Dairy",
            "Eggs"
        ]),
        new("Fresh Fruits & Vegetables",
        [
            "Fruits",
            "Vegetables",
            "Herbs"
        ]),
        new("Frozen Foods", []),
        new("Sweets & Bakery",
        [
            "Indian Sweets",
            "Bakery",
            "Cakes & Desserts"
        ]),
        new("Personal Care",
        [
            "Hair Care",
            "Skin Care",
            "Bath & Body",
            "Oral Care",
            "Baby Care"
        ]),
        new("Household",
        [
            "Cleaning",
            "Laundry",
            "Kitchen & Household"
        ]),
        new("Pooja Items", []),
        new(Other, []),
    ];

    public static string Format(string parent, string subcategory)
    {
        var p = parent.Trim();
        var s = subcategory.Trim();
        if (string.IsNullOrEmpty(p) && string.IsNullOrEmpty(s))
            return General;
        if (string.IsNullOrEmpty(s) || string.Equals(s, p, StringComparison.OrdinalIgnoreCase))
            return string.IsNullOrEmpty(p) ? General : p;
        if (string.IsNullOrEmpty(p))
            return s;
        return p + Separator + s;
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
                foreach (var sub in group.Subcategories)
                {
                    if (string.Equals(sub, value, StringComparison.OrdinalIgnoreCase))
                    {
                        parent = group.Name;
                        subcategory = sub;
                        return true;
                    }
                }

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
}
