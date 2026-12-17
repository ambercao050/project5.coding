document.addEventListener("DOMContentLoaded", function () {
	var stage = document.querySelector(".js-floating-stage");
	var shuffleButton = document.querySelector(".js-shuffle");
	var objects = window.GL_OBJECTS || [];
	var items = [];
	var zIndex = 1;
	var lastTime;
	var loading = false;
	var hoverPoint = null;
	var hoveredElement = null;
	var overlapLimit = .195;
	var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	var viewportWidth = window.innerWidth;
	var turns = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8];

	if (!stage || objects.length === 0) {
		return;
	}

	function shuffle(list) {
		var result = list.slice();

		for (var i = result.length - 1; i > 0; i -= 1) {
			var j = Math.floor(Math.random() * (i + 1));
			var current = result[i];
			result[i] = result[j];
			result[j] = current;
		}

		return result;
	}

	function viewport() {
		return {
			width: stage.clientWidth,
			height: stage.clientHeight
		};
	}

	function clamp(value, min, max) {
		return Math.max(min, Math.min(max, value));
	}

	function movementBounds(item, bounds) {
		return {
			x: Math.max(0, bounds.width - item.width),
			y: Math.max(0, bounds.height - item.height)
		};
	}

	function overlapCost(item, x, y, others, limit) {
		var cost = 0;

		for (var i = 0; i < others.length; i += 1) {
			var other = others[i];
			if (item === other) {
				continue;
			}

			var width = Math.min(x + item.width, other.x + other.width) - Math.max(x, other.x);
			var height = Math.min(y + item.height, other.y + other.height) - Math.max(y, other.y);
			if (width > 0 && height > 0) {
				var smallerArea = Math.min(item.width * item.height, other.width * other.height);
				cost += Math.max(0, width * height / smallerArea - limit);
			}
		}

		return cost;
	}

	function waitForImage(item) {
		return new Promise(function (resolve) {
			function settled() {
				var loaded = item.image.naturalWidth > 0;
				if (loaded) {
					item.ratio = item.image.naturalHeight / item.image.naturalWidth;
				}

				resolve(loaded);
			}

			if (item.image.complete) {
				settled();
			} else {
				item.image.addEventListener("load", settled, { once: true });
				item.image.addEventListener("error", settled, { once: true });
			}
		});
	}

	function setWidth(item, width) {
		item.width = width;
		item.height = width * item.ratio;
		item.el.style.width = item.width + "px";
	}

	function applyPosition(item) {
		item.el.style.transform = "translate3d(" + item.x + "px, " + item.y + "px, 0)";
	}

	function moveTo(item, x, y, bounds) {
		var max = movementBounds(item, bounds);
		item.x = clamp(x, 0, max.x);
		item.y = clamp(y, 0, max.y);
		item.motionTime = 0;
		item.escapeTime = 0;
		applyPosition(item);
	}

	function placeItems(group, bounds) {
		var order = group.slice().sort(function (a, b) { return b.height - a.height; });
		var bestCost = Infinity;
		var bestLayout;

		for (var attempt = 0; attempt < 12 && bestCost > 0; attempt += 1) {
			var placed = [];
			var layoutCost = 0;

			order.forEach(function (item) {
				var max = movementBounds(item, bounds);
				var bestSpot = { cost: Infinity };

				for (var sample = 0; sample < 100 && bestSpot.cost > 0; sample += 1) {
					// Include edges and midpoints for tightly packed viewports.
					var x = max.x * (sample % 3 ? Math.random() : Math.floor(Math.random() * 5) / 4);
					var y = max.y * (sample % 3 ? Math.random() : Math.floor(Math.random() * 5) / 4);
					var cost = overlapCost(item, x, y, placed, .14);
					if (cost < bestSpot.cost) {
						bestSpot = { x: x, y: y, cost: cost };
					}
				}

				item.x = bestSpot.x;
				item.y = bestSpot.y;
				layoutCost += overlapCost(item, item.x, item.y, placed, overlapLimit);
				placed.push(item);
			});

			if (layoutCost < bestCost) {
				bestCost = layoutCost;
				bestLayout = order.map(function (item) { return { x: item.x, y: item.y }; });
			}
		}

		order.forEach(function (item, index) {
			moveTo(item, bestLayout[index].x, bestLayout[index].y, bounds);
		});
	}

	function drift(item, dt, bounds) {
		var max = movementBounds(item, bounds);
		var forward = item.heading + item.turnRate * dt;
		var currentCost = overlapCost(item, item.x, item.y, items, overlapLimit);
		var stalled = false;
		var best;
		var exit;

		if (!item.motionTime) {
			item.motionStartX = item.x;
			item.motionStartY = item.y;
		}
		item.motionTime += dt;
		if (item.motionTime >= 1) {
			stalled = Math.hypot(item.x - item.motionStartX, item.y - item.motionStartY) <
				item.speed * item.motionTime * .3;
			item.motionTime = 0;
		}

		// Prefer a clear route, but commit briefly to the least-overlapping
		// escape route if neighbors block every direction or cause a tight loop.
		for (var i = 0; i < turns.length; i += 1) {
			var heading = forward + turns[i] * Math.PI / 8;
			var dx = max.x > 0 ? Math.cos(heading) * item.speed : 0;
			var dy = max.y > 0 ? Math.sin(heading) * item.speed : 0;
			var x = clamp(item.x + dx * dt, 0, max.x);
			var y = clamp(item.y + dy * dt, 0, max.y);
			var distance = Math.hypot(x - item.x, y - item.y);

			if (i === 0 && item.escapeTime > 0) {
				if (distance >= item.speed * dt * .7) {
					item.escapeTime = Math.max(0, item.escapeTime - dt);
					best = { x: x, y: y, heading: heading };
					break;
				}
				item.escapeTime = 0;
			}

			if (distance < item.speed * dt / 4) {
				continue;
			}

			var cost = overlapCost(item, x, y, items, overlapLimit);
			var lookAhead = stalled ? 1.4 : .65;
			var aheadX = item.x + dx * lookAhead;
			var aheadY = item.y + dy * lookAhead;
			var boundedX = clamp(aheadX, 0, max.x);
			var boundedY = clamp(aheadY, 0, max.y);
			var aheadCost = overlapCost(item, boundedX, boundedY, items, overlapLimit);
			var edgeCost = Math.abs(aheadX - boundedX) + Math.abs(aheadY - boundedY);
			var score = (cost + aheadCost) * 1000 + edgeCost + i * .15;
			var step = { x: x, y: y, heading: heading, score: score };

			if (!exit || score < exit.score) {
				exit = step;
			}

			if (!stalled && cost <= currentCost + 1e-8) {
				if (currentCost === 0 && aheadCost === 0 && edgeCost === 0) {
					best = step;
					break;
				}
				if (!best || score < best.score) {
					best = step;
				}
			}
		}

		if (!best && exit) {
			best = exit;
			item.escapeTime = .9;
		}

		if (best) {
			item.heading = best.heading % (Math.PI * 2);
			item.x = best.x;
			item.y = best.y;
			applyPosition(item);
		} else {
			item.heading = forward + item.turnRate;
		}
	}

	function bringToFront(element) {
		zIndex += 1;
		element.style.zIndex = zIndex;
	}

	function syncHover() {
		var hit = hoverPoint && document.elementFromPoint(hoverPoint.x, hoverPoint.y);
		var next = hit && hit.closest(".floating-object");
		if (next === hoveredElement) {
			return;
		}

		if (hoveredElement) {
			hoveredElement.classList.remove("is-hovered");
		}
		hoveredElement = next;
		if (hoveredElement) {
			hoveredElement.classList.add("is-hovered");
			bringToFront(hoveredElement);
		}
	}

	function createItem(object) {
		var el = document.createElement("a");
		var image = document.createElement("img");
		var title = document.createElement("span");
		var item = {
			id: object.id,
			el: el,
			image: image,
			x: 0,
			y: 0,
			ratio: 1,
			speed: 9 + Math.random() * 8,
			heading: Math.random() * Math.PI * 2,
			turnRate: (.025 + Math.random() * .045) * (Math.random() < .5 ? -1 : 1),
			motionTime: 0,
			escapeTime: 0,
			pointerId: null,
			dragMoved: false
		};

		el.className = "floating-object";
		el.href = "detail.html?id=" + encodeURIComponent(object.id);
		el.draggable = false;
		image.className = "floating-object__image";
		image.draggable = false;
		image.src = object.image;
		image.alt = "";
		title.className = "landing__title";
		title.textContent = object.name;
		el.append(image, title);

		el.addEventListener("dragstart", function (event) { event.preventDefault(); });

		el.addEventListener("focus", function () {
			if (el.matches(":focus-visible")) {
				bringToFront(el);
			}
		});

		el.addEventListener("pointerdown", function (event) {
			if (event.button !== 0 || !event.isPrimary || item.pointerId !== null) {
				return;
			}

			item.dragMoved = false;
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
				return;
			}

			el.setPointerCapture(event.pointerId);
			item.pointerId = event.pointerId;
			item.startPointerX = event.clientX;
			item.startPointerY = event.clientY;
			item.startX = item.x;
			item.startY = item.y;
			bringToFront(el);
		});

		el.addEventListener("pointermove", function (event) {
			if (item.pointerId !== event.pointerId) {
				return;
			}

			var dx = event.clientX - item.startPointerX;
			var dy = event.clientY - item.startPointerY;

			if (!item.dragMoved && Math.hypot(dx, dy) >= 5) {
				item.dragMoved = true;
				el.classList.add("is-dragging");
			}

			if (item.dragMoved) {
				moveTo(item, item.startX + dx, item.startY + dy, viewport());
			}
		});

		function finishPointer(event) {
			if (item.pointerId !== event.pointerId) {
				return;
			}

			item.pointerId = null;
			el.classList.remove("is-dragging");
		}

		el.addEventListener("pointerup", finishPointer);
		el.addEventListener("pointercancel", finishPointer);
		el.addEventListener("lostpointercapture", finishPointer);

		el.addEventListener("click", function (event) {
			if (item.dragMoved && event.detail > 0) {
				event.preventDefault();
			}
		});

		el.addEventListener("wheel", function (event) {
			if (!event.deltaY || event.ctrlKey || item.pointerId !== null) {
				return;
			}

			event.preventDefault();
			bringToFront(el);

			var width = clamp(
				item.width * (event.deltaY > 0 ? .92 : 1.08),
				viewportWidth / 5,
				viewportWidth * 2 / 3
			);

			if (width === item.width) {
				return;
			}

			// Keep the pixel under the pointer anchored while zooming.
			var rect = el.getBoundingClientRect();
			var scale = width / item.width;
			var x = item.x + (event.clientX - rect.left) * (1 - scale);
			var y = item.y + (event.clientY - rect.top) * (1 - scale);
			setWidth(item, width);
			moveTo(item, x, y, viewport());
		}, {
			passive: false
		});

		return item;
	}

	async function refreshObjects() {
		if (loading) {
			return;
		}

		loading = true;
		stage.setAttribute("aria-busy", "true");
		var count = 5 + Math.floor(Math.random() * 2);
		var pool = shuffle(objects);
		var selected = pool.slice(0, count);
		var currentIds = new Set(items.map(function (item) { return item.id; }));
		if (selected.length === items.length && pool.length > count && selected.every(function (object) {
			return currentIds.has(object.id);
		})) {
			selected[count - 1] = pool[count];
		}

		var next = selected.map(createItem);
		var loaded = await Promise.all(next.map(waitForImage));
		next = next.filter(function (item, index) { return loaded[index]; });
		next.forEach(function (item) {
			setWidth(item, viewportWidth / 3);
		});
		placeItems(next, viewport());
		zIndex = 1;
		items = next;
		stage.replaceChildren(...items.map(function (item) { return item.el; }));
		stage.removeAttribute("aria-busy");
		loading = false;
	}

	function animate(time) {
		var dt = lastTime === undefined ? 0 : Math.min(.04, (time - lastTime) / 1000);
		lastTime = time;

		if (!items.some(function (item) { return item.pointerId !== null; })) {
			// Check the actual topmost hit: the images can move, resize and
			// change stacking order even while the pointer stays still.
			syncHover();
		}

		if (dt && items.length && !reducedMotion.matches) {
			var bounds = viewport();
			var focused = document.activeElement;
			var focusedObject = focused && focused.matches(".floating-object:focus-visible") ? focused : null;
			items.forEach(function (item) {
				if (item.el !== hoveredElement && item.el !== focusedObject && item.pointerId === null) {
					drift(item, dt, bounds);
				} else {
					item.motionTime = 0;
					item.escapeTime = 0;
				}
			});
		}

		requestAnimationFrame(animate);
	}

	function trackHover(event) {
		hoverPoint = event.pointerType === "touch" ? null : { x: event.clientX, y: event.clientY };
	}

	window.addEventListener("pointerover", trackHover, { passive: true });
	window.addEventListener("pointermove", trackHover, { passive: true });
	window.addEventListener("pointerup", trackHover, { passive: true });
	window.addEventListener("pointerout", function (event) {
		if (!event.relatedTarget) {
			hoverPoint = null;
		}
	});

	window.addEventListener("blur", function () {
		hoverPoint = null;
		items.forEach(function (item) {
			var pointerId = item.pointerId;
			item.pointerId = null;
			item.el.classList.remove("is-dragging");
			if (pointerId !== null && item.el.hasPointerCapture(pointerId)) {
				item.el.releasePointerCapture(pointerId);
			}
		});
		syncHover();
	});

	window.addEventListener("resize", function () {
		var bounds = viewport();
		var scale = window.innerWidth / viewportWidth;
		viewportWidth = window.innerWidth;

		items.forEach(function (item) {
			setWidth(item, item.width * scale);
			moveTo(item, item.x * scale, item.y * scale, bounds);
		});
	});

	shuffleButton.addEventListener("click", refreshObjects);
	refreshObjects();
	requestAnimationFrame(animate);
});
