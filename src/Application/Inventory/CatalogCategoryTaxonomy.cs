namespace Supermarket.Application.Inventory;

/// <summary>
/// Standard supermarket category taxonomy (parent department to subcategories).
/// Stored on products as "{Parent} / {Subcategory}" in Product.Category.
/// </summary>
public static class CatalogCategoryTaxonomy
{
    public const string Separator = " / ";
    public const string General = "General";

    public sealed record Group(string Name, IReadOnlyList<string> Subcategories);

    public static IReadOnlyList<Group> Groups { get; } =
    [
        new("Grocery & Staples",
        [
            "Atta & Flour", "Rice", "Dal & Pulses", "Beans", "Grains", "Millets", "Sugar", "Salt",
            "Jaggery", "Cooking Oils", "Ghee", "Masala & Spices", "Dry Fruits", "Nuts & Seeds"
        ]),
        new("Snacks & Namkeen",
        [
            "Indian Snacks", "Namkeen", "Chips", "Bhujia", "Bakarwadi", "Samosa", "Kachori", "Papad",
            "Roasted Snacks", "Popcorn", "Makhana", "Trail Mix"
        ]),
        new("Biscuits & Bakery",
        [
            "Biscuits", "Cookies", "Cream Biscuits", "Crackers", "Bread", "Buns", "Cakes", "Rusk",
            "Khari", "Muffins", "Bakery Snacks"
        ]),
        new("Instant Food & Ready to Eat",
        [
            "Noodles", "Pasta", "Instant Noodles", "Ready-to-Eat Meals", "Ready-to-Cook", "Soup",
            "Poha", "Upma", "Instant Mixes", "Frozen Snacks"
        ]),
        new("Beverages",
        [
            "Soft Drinks", "Juices", "Energy Drinks", "Sports Drinks", "Water", "Soda", "Tea",
            "Coffee", "Health Drinks", "Milk Drinks", "Coconut Water"
        ]),
        new("Dairy & Eggs",
        [
            "Milk", "Curd", "Yogurt", "Paneer", "Cheese", "Butter", "Cream", "Lassi", "Buttermilk", "Eggs"
        ]),
        new("Fresh Fruits & Vegetables",
        [
            "Fresh Fruits", "Vegetables", "Leafy Vegetables", "Exotic Vegetables", "Herbs",
            "Cut Fruits", "Cut Vegetables"
        ]),
        new("Frozen Foods",
        [
            "Frozen Vegetables", "Frozen Fruits", "Frozen Paratha", "Frozen Samosa", "Frozen Spring Rolls",
            "Frozen Snacks", "Ice Cream", "Frozen Desserts"
        ]),
        new("Sweets & Desserts",
        [
            "Indian Sweets", "Mithai", "Halwa", "Gulab Jamun", "Rasgulla", "Barfi", "Ladoo",
            "Ice Cream", "Cakes", "Desserts"
        ]),
        new("Personal Care",
        [
            "Shampoo", "Conditioner", "Hair Oil", "Soap", "Body Wash", "Face Wash", "Face Cream",
            "Moisturizer", "Sunscreen", "Deodorant", "Perfume", "Oral Care", "Shaving & Grooming"
        ]),
        new("Household Cleaning",
        [
            "Dishwash", "Laundry Detergent", "Fabric Softener", "Floor Cleaner", "Toilet Cleaner",
            "Bathroom Cleaner", "Kitchen Cleaner", "Disinfectants", "Garbage Bags", "Cleaning Tools",
            "Sponges & Scrubbers"
        ]),
        new("Home & Kitchen",
        [
            "Kitchen Storage", "Containers", "Bottles", "Lunch Boxes", "Foil & Cling Wrap",
            "Paper Products", "Kitchen Accessories", "Cookware", "Serving Items", "Household Essentials"
        ]),
        new("Baby Care",
        [
            "Baby Food", "Baby Diapers", "Baby Wipes", "Baby Shampoo", "Baby Soap", "Baby Lotion",
            "Baby Powder", "Baby Accessories", "Baby Hygiene"
        ]),
        new("Pet Care",
        [
            "Dog Food", "Cat Food", "Pet Treats", "Pet Toys", "Pet Grooming", "Pet Hygiene", "Pet Accessories"
        ]),
        new("Pooja & Religious",
        [
            "Agarbatti", "Dhoop", "Camphor", "Diyas", "Cotton Wicks", "Pooja Oil", "Pooja Items",
            "Kumkum", "Haldi", "Pooja Kits"
        ]),
        new("Beauty & Cosmetics",
        [
            "Makeup", "Lipstick", "Foundation", "Kajal", "Eyeliner", "Nail Care", "Skincare",
            "Hair Care", "Fragrance", "Beauty Accessories"
        ]),
        new("Electronics & Accessories",
        [
            "Mobile Accessories", "Chargers", "Cables", "Earphones", "Power Banks", "Batteries",
            "Small Electronics", "Smart Accessories"
        ]),
        new("Stationery & Books",
        [
            "Pens", "Pencils", "Notebooks", "School Supplies", "Office Supplies", "Art Supplies",
            "Books", "Children's Books"
        ]),
        new("Clothing & Lifestyle",
        [
            "Socks", "Slippers", "Innerwear", "Towels", "Bags", "Accessories", "Seasonal Items"
        ]),
        new("Health & Wellness",
        [
            "Vitamins", "Health Drinks", "Protein Foods", "Ayurvedic Products", "First Aid",
            "Personal Hygiene", "Wellness Products"
        ]),
        new("Household Essentials",
        [
            "Batteries", "Candles", "Matches", "Light Bulbs", "Extension Boards", "Umbrellas",
            "Mosquito Repellents", "Tissues", "Toilet Paper", "Paper Towels"
        ]),
        new(General, [General]),
    ];

    public static string Format(string parent, string subcategory)
    {
        var p = parent.Trim();
        var s = subcategory.Trim();
        if (string.IsNullOrEmpty(p) && string.IsNullOrEmpty(s))
            return General;
        if (string.Equals(p, General, StringComparison.OrdinalIgnoreCase)
            || string.Equals(s, General, StringComparison.OrdinalIgnoreCase))
            return General;
        if (string.IsNullOrEmpty(s))
            return string.IsNullOrEmpty(p) ? General : p;
        if (string.IsNullOrEmpty(p))
            return s;
        return p + Separator + s;
    }

    public static bool TryParse(string? raw, out string parent, out string subcategory)
    {
        parent = General;
        subcategory = General;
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
                    subcategory = group.Subcategories[0];
                    return true;
                }
            }

            parent = General;
            subcategory = value;
            return true;
        }

        parent = value[..idx].Trim();
        subcategory = value[(idx + Separator.Length)..].Trim();
        if (string.IsNullOrEmpty(parent))
            parent = General;
        if (string.IsNullOrEmpty(subcategory))
            subcategory = General;
        return true;
    }
}

