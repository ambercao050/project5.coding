(function () {
	var layer = document.querySelector(".detail__image-layer");
	var header = document.querySelector(".site-header");
	var gallery = document.querySelector(".detail__related");
	var selector = ".detail__image, .detail__gallery-item img, .detail__related-link, .page-detail .lucky-button, .detail__moved-image";
	var moved = new Map();
	var order = 0;
	var active = null;
	var suppressClick = false;
	var viewportWidth = window.innerWidth;

	if (!layer) {
		return;
	}

	function handleFor(target) {
		var handle = target.closest && target.closest(selector);
		return handle && !handle.classList.contains("detail__image-slot") ? handle : null;
	}

	function imageFor(handle) {
		return handle.matches("img") ? handle : handle.querySelector("img");
	}

	function clamp(value, min, max) {
		return Math.min(max, Math.max(min, value));
	}

	function place(state, x, y) {
		var height = state.width * state.ratio;
		var top = header ? header.offsetHeight : 0;
		// Keep a reachable part of the picture on screen, even for tall PNGs.
		var gripX = Math.min(32, state.width, window.innerWidth / 2);
		var gripY = Math.min(32, height, Math.max(0, window.innerHeight - top) / 2);
		state.x = clamp(x, gripX - state.width, window.innerWidth - gripX);
		state.y = clamp(y, top + gripY - height, window.innerHeight - gripY);
		state.handle.style.setProperty("--image-width", state.width + "px");
		state.handle.style.setProperty("--image-x", state.x + "px");
		state.handle.style.setProperty("--image-y", state.y + "px");
	}

	function raise(handle) {
		order += 1;
		handle.style.setProperty("--image-order", order);
	}

	function lift(handle) {
		var existing = moved.get(handle);
		if (existing) {
			return existing;
		}

		var image = imageFor(handle);
		var rect = (handle.matches(".lucky-button") ? handle : image).getBoundingClientRect();
		var width = rect.width;
		var x = rect.left;
		var y = rect.top;

		if (handle.matches(".detail__image")) {
			// The desktop main image is letterboxed by object-fit: contain.
			width = Math.min(rect.width, rect.height * image.naturalWidth / image.naturalHeight);
			x += (rect.width - width) / 2;
			y += (rect.height - width * image.naturalHeight / image.naturalWidth) / 2;
		}

		var slot = handle.cloneNode(true);
		slot.classList.add("detail__image-slot");
		slot.setAttribute("inert", "");
		slot.setAttribute("aria-hidden", "true");
		var focused = document.activeElement === handle;

		handle.replaceWith(slot);
		handle.classList.add("detail__moved-image");
		layer.appendChild(handle);

		var state = {
			handle: handle,
			ratio: image.naturalHeight / image.naturalWidth,
			slot: slot,
			width: width,
			zoomed: false
		};

		// Let the layout slot follow the normal asset if a detail-only PNG arrives later.
		image.addEventListener("load", function () {
			imageFor(slot).src = image.src;
			state.ratio = image.naturalHeight / image.naturalWidth;
		});

		moved.set(handle, state);
		place(state, x, y);
		raise(handle);
		if (focused) {
			handle.focus({ preventScroll: true });
		}
		return state;
	}

	document.addEventListener("dragstart", function (event) {
		if (handleFor(event.target)) {
			event.preventDefault();
		}
	});

	window.addEventListener("pointerdown", function (event) {
		if (!event.isPrimary || event.button !== 0 || active) {
			return;
		}

		suppressClick = false;
		var handle = handleFor(event.target);
		if (!handle || !imageFor(handle).naturalWidth || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}

		active = { id: event.pointerId, handle: handle, startX: event.clientX, startY: event.clientY };
	}, true);

	window.addEventListener("pointermove", function (event) {
		if (!active || active.id !== event.pointerId) {
			return;
		}

		var dx = event.clientX - active.startX;
		var dy = event.clientY - active.startY;

		if (!active.state) {
			if (Math.hypot(dx, dy) < 5) {
				return;
			}

			// Capture on a stable element before moving the image out of its slot.
			layer.setPointerCapture(event.pointerId);
			active.state = lift(active.handle);
			active.originX = active.state.x;
			active.originY = active.state.y;
			active.handle.classList.add("is-dragging");
			raise(active.handle);
		}

		event.preventDefault();
		place(active.state, active.originX + dx, active.originY + dy);
	}, { capture: true, passive: false });

	function finish(event) {
		if (!active || (event.type !== "blur" && event.pointerId !== active.id)) {
			return;
		}

		suppressClick = Boolean(active.state);
		active.handle.classList.remove("is-dragging");
		var id = active.id;
		active = null;
		if (layer.hasPointerCapture(id)) {
			layer.releasePointerCapture(id);
		}
	}

	window.addEventListener("pointerup", finish, true);
	window.addEventListener("pointercancel", finish, true);
	window.addEventListener("blur", finish);
	layer.addEventListener("lostpointercapture", function (event) {
		if (event.target === layer) {
			finish(event);
		}
	});

	window.addEventListener("click", function (event) {
		if (suppressClick && event.detail > 0) {
			suppressClick = false;
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	}, true);

	document.addEventListener("wheel", function (event) {
		var handle = handleFor(event.target);
		if (!handle || !imageFor(handle).naturalWidth || !event.deltaY || event.ctrlKey || active) {
			return;
		}

		event.preventDefault();
		var state = lift(handle);
		var pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
		var width = clamp(
			state.width * Math.exp(clamp(-pixels * .002, -.35, .35)),
			viewportWidth / 5,
			viewportWidth * 2 / 3
		);
		var scale = width / state.width;
		var x = event.clientX + (state.x - event.clientX) * scale;
		var y = event.clientY + (state.y - event.clientY) * scale;

		state.width = width;
		state.zoomed = true;
		place(state, x, y);
		raise(handle);
	}, { passive: false });

	window.addEventListener("resize", function () {
		var factor = window.innerWidth / viewportWidth;
		viewportWidth = window.innerWidth;
		moved.forEach(function (state) {
			if (state.zoomed) {
				state.width *= factor;
			}
			place(state, state.x, state.y);
		});
	});

	if (gallery) {
		new MutationObserver(function () {
			moved.forEach(function (state, handle) {
				if (!state.slot.isConnected) {
					handle.remove();
					moved.delete(handle);
				}
			});
		}).observe(gallery, { childList: true, subtree: true });
	}
})();
