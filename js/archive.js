document.addEventListener("DOMContentLoaded", function () {
	var objects = window.GL_OBJECTS || [];
	var tagLabels = {
		love: "Love",
		wealth: "Wealth",
		health: "Health",
		protection: "Protection",
		"good-omens": "Good Omens",
		"wish-fulfillment": "Wish Fulfillment",
		"good-fortune": "Good Fortune"
	};

	function makeText(className, text) {
		var node = document.createElement("span");
		node.className = className;
		node.textContent = text;
		return node;
	}

	function makeTag(tag) {
		var node = document.createElement("span");
		node.className = "tag tag--" + tag;
		node.textContent = tagLabels[tag] || tag;
		return node;
	}

	function makeRow(object) {
		var item = document.createElement("li");
		var link = document.createElement("a");
		var meta = document.createElement("span");
		var tags = document.createElement("span");
		var image = document.createElement("img");

		item.className = "archive__item";
		link.className = "object-row";
		link.href = "detail.html?id=" + encodeURIComponent(object.id);
		meta.className = "object-row__meta";
		tags.className = "object-row__tags";
		image.className = "object-row__thumb";
		image.src = object.image;
		image.alt = "";

		meta.appendChild(makeText("object-row__name", object.name));
		meta.appendChild(makeText("object-row__belief", object.belief));
		meta.appendChild(makeText("object-row__region", object.regions.join(" / ")));

		object.tags.forEach(function (tag) {
			tags.appendChild(makeTag(tag));
		});

		meta.appendChild(tags);
		link.appendChild(meta);
		link.appendChild(image);
		item.appendChild(link);

		return item;
	}

	// List an object under its first matching category in menu order.
	// Its row still shows every assigned tag.
	var renderedIds = new Set();
	Object.keys(tagLabels).forEach(function (tag) {
		var section = document.getElementById(tag);
		var list = section && section.querySelector(".archive__list");

		if (!list) {
			return;
		}

		list.textContent = "";

		objects.forEach(function (object) {
			if (object.tags.includes(tag) && !renderedIds.has(object.id)) {
				renderedIds.add(object.id);
				list.appendChild(makeRow(object));
			}
		});
	});
});
