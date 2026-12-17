document.addEventListener("DOMContentLoaded", function () {
	var toggle = document.querySelector(".js-menu-trigger");
	var menu = document.getElementById("site-menu");

	if (!toggle || !menu) {
		return;
	}

	var label = toggle.querySelector(".site-header__toggle-label");

	function isOpen() {
		return toggle.getAttribute("aria-expanded") === "true";
	}

	function setOpen(open) {
		toggle.setAttribute("aria-expanded", open ? "true" : "false");
		menu.hidden = !open;

		if (label) {
			label.textContent = open ? "Close menu" : "Open menu";
		}
	}

	setOpen(false);

	toggle.addEventListener("click", function () {
		setOpen(!isOpen());
	});

	document.addEventListener("keydown", function (event) {
		if (event.key === "Escape" && isOpen()) {
			setOpen(false);
			toggle.focus();
		}
	});

	menu.addEventListener("click", function (event) {
		if (!event.target.closest("a")) {
			return;
		}

		window.setTimeout(function () {
			setOpen(false);
		}, 0);
	});

	document.addEventListener("click", function (event) {
		if (!isOpen()) {
			return;
		}

		if (menu.contains(event.target) || toggle.contains(event.target)) {
			return;
		}

		setOpen(false);
	});

	document.querySelectorAll(".js-lucky-random").forEach(function (link) {
		link.addEventListener("click", function (event) {
			var objects = window.GL_OBJECTS || [];
			var params = new URLSearchParams(window.location.search);
			var currentId = params.get("id");
			var candidates = objects.filter(function (object) {
				return object.id !== currentId;
			});

			if (candidates.length === 0) {
				return;
			}

			var next = candidates[Math.floor(Math.random() * candidates.length)];
			event.preventDefault();
			window.location.href = "detail.html?id=" + encodeURIComponent(next.id);
		});
	});
});
