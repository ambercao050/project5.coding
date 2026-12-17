document.addEventListener("DOMContentLoaded", function () {
	var params = new URLSearchParams(window.location.search);
	var id = params.get("id") || "013-fortune-cookie";
	var objects = window.GL_OBJECTS || [];
	var object = objects.find(function (item) {
		return item.id === id;
	}) || objects.find(function (item) {
		return item.id === "013-fortune-cookie";
	});
	var image = document.querySelector(".detail__image");

	if (!object) {
		return;
	}

	document.body.dataset.objectId = object.id;
	document.title = object.name + " — GOOD LUCK";

	function clear(node) {
		while (node && node.firstChild) {
			node.removeChild(node.firstChild);
		}
	}

	function setCopy(container, text) {
		var span = document.createElement("span");
		span.className = "detail__copy";
		span.textContent = text;
		container.replaceChildren(span);
	}

	function appendParagraphs(container, text) {
		clear(container);

		text.split(/\n{2,}/).forEach(function (paragraph) {
			var trimmed = paragraph.trim();

			if (!trimmed) {
				return;
			}

			var p = document.createElement("p");
			setCopy(p, trimmed);
			container.appendChild(p);
		});
	}

	function setDetailImage() {
		if (!image) {
			return;
		}

		image.src = object.image;
		image.alt = object.name;

		var match = object.image.match(/^(.*?)(\.png)$/);

		if (!match) {
			return;
		}

		var candidates = [
			match[1] + "—detail" + match[2],
			match[1] + "--detail" + match[2]
		];

		function tryDetailImage(index) {
			if (!candidates[index]) {
				return;
			}

			var tester = new Image();

			tester.onload = function () {
				image.src = candidates[index];
			};

			tester.onerror = function () {
				tryDetailImage(index + 1);
			};

			tester.src = candidates[index];
		}

		tryDetailImage(0);
	}

	function renderGallery() {
		var gallery = document.querySelector(".detail__gallery");

		if (!gallery) {
			return;
		}

		clear(gallery);
		gallery.className = "detail__gallery";

		if (!object.supplementary || object.supplementary.length === 0) {
			gallery.classList.add("detail__gallery--none");
			return;
		}

		gallery.classList.add("detail__gallery--full");

		object.supplementary.forEach(function (src) {
			var figure = document.createElement("figure");
			var img = document.createElement("img");

			figure.className = "detail__gallery-item";
			img.src = src;
			img.alt = "";
			figure.appendChild(img);
			gallery.appendChild(figure);
		});
	}

	function renderLinks() {
		var list = document.querySelector(".detail__link-list");

		if (!list) {
			return;
		}

		clear(list);

		object.links.forEach(function (href) {
			var item = document.createElement("li");
			var link = document.createElement("a");

			link.className = "detail__link";
			link.href = href;
			link.textContent = "Read more about this object";
			item.appendChild(link);
			list.appendChild(item);
		});
	}

	function specificBeliefs(entry) {
		return entry.belief ? entry.belief.split(/\s*\/\s*/).filter(Boolean) : [];
	}

	function renderConnections() {
		var connections = document.querySelector(".detail__connections");
		var list = connections && connections.querySelector(".tag-list");
		var panel = connections && connections.querySelector(".detail__related");
		var activeButton = null;

		if (!list || !panel) {
			return;
		}

		clear(list);

		function renderRelated(label, matches) {
			var related = objects.filter(function (entry) {
				return entry.id !== object.id && matches(entry);
			});

			if (!related.length) {
				var message = document.createElement("p");
				setCopy(message, "No other objects with this tag yet.");
				panel.appendChild(message);
				return;
			}

			var results = document.createElement("ul");
			results.className = "detail__related-list";
			results.setAttribute("aria-label", "Other objects tagged " + label);

			related.forEach(function (entry) {
				var item = document.createElement("li");
				var link = document.createElement("a");
				var thumbnail = document.createElement("img");

				link.className = "detail__related-link";
				link.href = "detail.html?id=" + encodeURIComponent(entry.id);
				thumbnail.src = entry.image;
				thumbnail.alt = entry.name;
				link.appendChild(thumbnail);
				item.appendChild(link);
				results.appendChild(item);
			});

			panel.appendChild(results);
		}

		function addTag(label, matches) {
			var item = document.createElement("li");
			var button = document.createElement("button");

			button.className = "tag";
			button.type = "button";
			button.textContent = label;
			button.setAttribute("aria-expanded", "false");
			button.setAttribute("aria-controls", panel.id);

			button.addEventListener("click", function () {
				var opening = activeButton !== button;
				if (activeButton) {
					activeButton.setAttribute("aria-expanded", "false");
				}

				clear(panel);
				panel.hidden = !opening;
				activeButton = opening ? button : null;

				if (opening) {
					button.setAttribute("aria-expanded", "true");
					renderRelated(label, matches);
				}
			});

			item.appendChild(button);
			list.appendChild(item);
		}

		object.regions.forEach(function (region) {
			addTag(region, function (entry) { return entry.regions.includes(region); });
		});

		specificBeliefs(object).forEach(function (belief) {
			addTag(belief, function (entry) { return specificBeliefs(entry).includes(belief); });
		});
	}

	var title = document.querySelector(".detail__title");
	var quote = document.querySelector(".detail__quote p");
	var notes = document.querySelector(".detail__notes");

	if (title) {
		setCopy(title, object.name);
	}

	if (quote) {
		setCopy(quote, object.quote);
	}

	if (notes) {
		appendParagraphs(notes, object.notes);
	}

	setDetailImage();
	renderGallery();
	renderLinks();
	renderConnections();
	document.body.classList.add("is-detail-ready");
});
